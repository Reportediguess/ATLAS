"""Privacy-safe security audit events.

The audit trail records *who* did *what* to *which resource* and whether it was
allowed. It deliberately stores no sensitive values: callers pass a coarse set
of category names such as ``medical`` or ``contact`` — never the medical text,
phone number, email address or coordinates themselves.

Events are written inside the caller's transaction so a failed operation does
not leave a misleading "allowed" event behind.
"""

from __future__ import annotations

import uuid
from typing import Iterable

from ..utils import iso

ALLOWED_CATEGORIES = frozenset({"profile", "medical", "contact", "location"})
ALLOWED_OUTCOMES = frozenset({"allowed", "denied", "revoked", "granted"})


def log_event(
    conn,
    *,
    actor: dict | None,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    outcome: str = "allowed",
    categories: Iterable[str] | None = None,
) -> None:
    """Append one audit row. ``detail`` is a sorted category list only."""
    safe_categories: list[str] = []
    if categories:
        safe_categories = sorted({str(c) for c in categories if str(c) in ALLOWED_CATEGORIES})
    note = ",".join(safe_categories)
    conn.execute(
        """
        INSERT INTO security_audit
            (id, actor_id, actor_role, action, resource_type, resource_id, outcome, detail, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            f"aud-{uuid.uuid4().hex[:20]}",
            (actor or {}).get("id"),
            (actor or {}).get("role"),
            str(action)[:80],
            str(resource_type)[:40],
            str(resource_id or "")[:80],
            outcome if outcome in ALLOWED_OUTCOMES else "allowed",
            note,
            iso(),
        ),
    )


def granted_categories(consents: dict) -> list[str]:
    """Return the sensitive categories a requester has consented to share."""
    return [name for name in ("medical", "contact", "location") if consents.get(name)]


def log_denial(
    conn,
    *,
    actor: dict | None,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    categories: Iterable[str] | None = None,
) -> None:
    """Record a denied attempt and commit it before the caller raises.

    A rejected request normally rolls back, which would discard its audit row.
    Denials are therefore committed immediately; they never carry data changes.
    """
    log_event(
        conn,
        actor=actor,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        outcome="denied",
        categories=categories,
    )
    conn.commit()
