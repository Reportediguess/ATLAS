"""Offline-first SOS records with idempotent client IDs.

Delivery semantics are deliberately conservative:

* The record is created when the server receives it (``status='received'``).
* Only an explicit responder acknowledgement moves it to ``acknowledged``.
* A repeated POST with the same ``client_id`` returns the existing record and
  never creates a duplicate. This is what makes the frontend retry loop safe.
* Creating an SOS also creates a linked assistance request so the volunteer
  queue can see it. Neither action contacts an emergency service.
"""

from __future__ import annotations

import sqlite3
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from ..db import db_session, encode_json
from ..deps import current_user, require_volunteer
from ..serializers import sos_dict
from ..utils import iso

router = APIRouter(prefix="/sos", tags=["sos"])

ALLOWED_SEVERITY = {"low", "medium", "high", "critical"}


class SosPayload(BaseModel):
    client_id: str = Field(min_length=8, max_length=80)
    hazard_type: str = Field(default="General", max_length=60)
    severity: str = Field(default="high", max_length=20)
    people: int = Field(default=1, ge=1, le=500)
    need: str = Field(default="", max_length=600)
    notes: str = Field(default="", max_length=600)
    contact_name: str = Field(default="", max_length=120)
    contact_phone: str = Field(default="", max_length=40)
    consent_location: bool = False
    location: dict[str, Any] | None = None
    profile_snapshot: dict[str, Any] | None = None
    created_at_client: str = Field(min_length=4, max_length=40)


def _response(row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "clientId": row["client_id"],
        "status": row["status"],
        "receivedAt": row["received_at"],
        "acknowledgedAt": row["acknowledged_at"],
        "acknowledgedBy": row["acknowledged_by"],
        "isDemo": True,
        "notice": (
            "The backend recorded this SOS. No emergency service, dispatch centre or responder "
            "has been contacted by this demonstration. Call 112 in a real emergency."
        ),
    }


def _create_linked_request(conn, sos_id: str, payload: SosPayload, user: dict) -> None:
    """Create one assistance request per SOS so volunteers can see it."""
    request_id = f"req-sos-{sos_id[:8]}"
    existing = conn.execute("SELECT id FROM requests WHERE id = ?", (request_id,)).fetchone()
    if existing:
        return
    now = iso()
    location = payload.location or {}
    count = conn.execute("SELECT COUNT(*) AS n FROM requests").fetchone()["n"]
    timeline = [
        {"at": payload.created_at_client, "label": "SOS submitted on device", "note": "Original device timestamp preserved."},
        {"at": now, "label": "Received by demonstration backend", "note": "No emergency service was contacted."},
    ]
    conn.execute(
        """
        INSERT INTO requests
            (id, code, user_id, requester_name, requester_email, type, severity, status, need, notes,
             people, skills_required, lat, lon, location_name, district, state, location_precision,
             contact_consent, contact_phone, source, assigned_volunteer_id, assigned_volunteer_name,
             created_at, updated_at, is_demo, timeline)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, '[]', ?, ?, ?, ?, ?, 'approximate', ?, ?, 'sos',
                NULL, NULL, ?, ?, 1, ?)
        """,
        (
            request_id,
            f"REQ-{3300 + count + 1}",
            user["id"],
            payload.contact_name or user["name"],
            user["email"],
            payload.hazard_type,
            payload.severity if payload.severity in ALLOWED_SEVERITY else "high",
            payload.need or "SOS submitted without a written description.",
            payload.notes,
            payload.people,
            location.get("lat"),
            location.get("lon"),
            location.get("name") or "",
            location.get("district") or "",
            location.get("state") or "",
            1 if payload.consent_location else 0,
            payload.contact_phone,
            payload.created_at_client,
            now,
            encode_json(timeline),
        ),
    )


@router.post("", status_code=status.HTTP_201_CREATED)
def create_sos(payload: SosPayload, user: dict = Depends(current_user)):
    client_id = payload.client_id.strip()
    now = iso()
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM sos WHERE client_id = ?", (client_id,)).fetchone()
        if existing:
            return {**_response(existing), "duplicate": True}

        sos_id = f"sos-{uuid.uuid4().hex[:12]}"
        try:
            conn.execute(
                """
                INSERT INTO sos
                    (id, client_id, user_id, hazard_type, severity, people, need, notes, contact_name,
                     contact_phone, consent_location, location, profile_snapshot, status,
                     created_at_client, received_at, acknowledged_at, acknowledged_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?, NULL, NULL)
                """,
                (
                    sos_id,
                    client_id,
                    user["id"],
                    payload.hazard_type,
                    payload.severity if payload.severity in ALLOWED_SEVERITY else "high",
                    payload.people,
                    payload.need,
                    payload.notes,
                    payload.contact_name or user["name"],
                    payload.contact_phone,
                    1 if payload.consent_location else 0,
                    encode_json(payload.location) if payload.location else None,
                    encode_json(payload.profile_snapshot) if payload.profile_snapshot else None,
                    payload.created_at_client,
                    now,
                ),
            )
        except sqlite3.IntegrityError:
            # Concurrent retry: return the row that won the race.
            conn.rollback()
            existing = conn.execute("SELECT * FROM sos WHERE client_id = ?", (client_id,)).fetchone()
            if not existing:
                raise
            return {**_response(existing), "duplicate": True}

        _create_linked_request(conn, sos_id, payload, user)
        row = conn.execute("SELECT * FROM sos WHERE id = ?", (sos_id,)).fetchone()
    return _response(row)


@router.get("")
def list_sos(user: dict = Depends(current_user)):
    with db_session() as conn:
        if user["role"] == "admin":
            rows = conn.execute("SELECT * FROM sos ORDER BY received_at DESC").fetchall()
        elif user["role"] == "volunteer":
            rows = conn.execute(
                "SELECT * FROM sos WHERE user_id = ? OR status = 'received' ORDER BY received_at DESC",
                (user["id"],),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM sos WHERE user_id = ? ORDER BY received_at DESC",
                (user["id"],),
            ).fetchall()
    return {"sos": [sos_dict(r) for r in rows], "meta": {"isDemo": True, "delivery": "backend record only" }}


@router.post("/{sos_id}/acknowledge")
def acknowledge_sos(sos_id: str, user: dict = Depends(require_volunteer)):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM sos WHERE id = ? OR client_id = ?", (sos_id, sos_id)).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="SOS record not found.")
        if row["status"] == "acknowledged":
            return {**_response(row), "duplicate": True}
        now = iso()
        conn.execute(
            "UPDATE sos SET status = 'acknowledged', acknowledged_at = ?, acknowledged_by = ? WHERE id = ?",
            (now, user["name"], row["id"]),
        )
        updated = conn.execute("SELECT * FROM sos WHERE id = ?", (row["id"],)).fetchone()
    return {**_response(updated), "duplicate": False}
