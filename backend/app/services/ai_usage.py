"""Per-user assistant rate limiting and usage accounting.

Only counts, engine names, model names and timing are stored. Message text,
retrieved passages and tool results are deliberately never written to the
database or logs. This keeps emergency content out of the assistant audit trail.

The minute window is in-process (the demonstration runs a single Uvicorn
worker). The daily counter is persisted in SQLite so a restart does not reset it.
"""

from __future__ import annotations

import threading
import time
import uuid
from collections import defaultdict
from datetime import timedelta
from typing import Any

from fastapi import HTTPException, status

from ..config import AI_DAILY_LIMIT, AI_RATE_LIMIT_PER_MINUTE, AI_USAGE_RETENTION_DAYS
from ..db import db_session
from ..utils import iso, utcnow

_LOCK = threading.Lock()
_MINUTE_HITS: dict[str, list[float]] = defaultdict(list)


def reset_rate_limits() -> None:
    """Test helper: clear the in-process minute window."""
    with _LOCK:
        _MINUTE_HITS.clear()


def _today() -> str:
    return utcnow().date().isoformat()


def _daily_count(user_id: str) -> int:
    with db_session() as conn:
        row = conn.execute(
            "SELECT requests FROM ai_usage WHERE user_id = ? AND day = ?",
            (user_id, _today()),
        ).fetchone()
    return int(row["requests"]) if row else 0


def check_rate_limit(user_id: str) -> None:
    """Raise 429 when the caller is over the minute or daily allowance."""
    now = time.monotonic()
    with _LOCK:
        hits = [hit for hit in _MINUTE_HITS[user_id] if now - hit < 60]
        if len(hits) >= AI_RATE_LIMIT_PER_MINUTE:
            retry = max(1, round(60 - (now - hits[0])))
            _MINUTE_HITS[user_id] = hits
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"You have reached the assistant limit of {AI_RATE_LIMIT_PER_MINUTE} requests per minute. "
                    f"Try again in {retry} seconds."
                ),
                headers={"Retry-After": str(retry)},
            )
        hits.append(now)
        _MINUTE_HITS[user_id] = hits

    if _daily_count(user_id) >= AI_DAILY_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"You have reached the daily assistant limit of {AI_DAILY_LIMIT} requests. "
                "The limit resets at midnight UTC."
            ),
        )


def record_usage(
    user_id: str,
    *,
    engine: str,
    model: str = "",
    duration_ms: int = 0,
    ok: bool = True,
    tokens: int = 0,
) -> None:
    """Increment today's counter and append a content-free event row."""
    day = _today()
    now = iso()
    cutoff = iso(utcnow() - timedelta(days=max(1, AI_USAGE_RETENTION_DAYS)))
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO ai_usage (user_id, day, requests, tokens, last_request_at)
            VALUES (?, ?, 1, ?, ?)
            ON CONFLICT(user_id, day) DO UPDATE SET
                requests = requests + 1,
                tokens = tokens + excluded.tokens,
                last_request_at = excluded.last_request_at
            """,
            (user_id, day, max(0, int(tokens)), now),
        )
        conn.execute(
            "INSERT INTO ai_events (id, user_id, engine, model, duration_ms, ok, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                f"aie-{uuid.uuid4().hex[:12]}",
                user_id,
                engine[:40],
                model[:80],
                max(0, int(duration_ms)),
                1 if ok else 0,
                now,
            ),
        )
        # Cheap retention sweep; one indexed delete per request is acceptable
        # for the demonstration data volume.
        conn.execute("DELETE FROM ai_events WHERE created_at < ?", (cutoff,))


def usage_snapshot(user_id: str) -> dict[str, Any]:
    day = _today()
    with db_session() as conn:
        row = conn.execute(
            "SELECT requests, tokens, last_request_at FROM ai_usage WHERE user_id = ? AND day = ?",
            (user_id, day),
        ).fetchone()
    used = int(row["requests"]) if row else 0
    return {
        "day": day,
        "requestsToday": used,
        "tokensToday": int(row["tokens"]) if row else 0,
        "lastRequestAt": row["last_request_at"] if row else None,
        "perMinuteLimit": AI_RATE_LIMIT_PER_MINUTE,
        "dailyLimit": AI_DAILY_LIMIT,
        "remainingToday": max(0, AI_DAILY_LIMIT - used),
    }
