"""Offline-first SOS records with idempotent client IDs.

Delivery semantics are deliberately conservative:

* The record is created when the server receives it (``status='received'``).
* Only an explicit responder action changes the operational status.
* A repeated POST with the same ``client_id`` returns the existing record and
  never creates a duplicate. This is what makes the frontend retry loop safe.
* Creating an SOS also creates a linked assistance request and in-app
  notifications for eligible verified volunteers. Nothing contacts an emergency
  service, sends an SMS/email, or places a telephone call.
"""

from __future__ import annotations

import sqlite3
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from ..db import db_session, decode_json, encode_json
from ..deps import current_user, require_volunteer
from ..serializers import sos_dict
from ..services import matching_service
from ..utils import iso

router = APIRouter(prefix="/sos", tags=["sos"])

ALLOWED_SEVERITY = {"low", "medium", "high", "critical"}
ACTIVE_STATUSES = {"received", "accepted", "acknowledged", "en_route", "on_scene"}
RESPONDER_STATUSES = {"en_route", "on_scene", "completed", "cancelled"}

STATUS_LABELS = {
    "received": "Received by demonstration backend",
    "accepted": "Accepted by volunteer",
    "acknowledged": "Acknowledged by volunteer",
    "en_route": "Volunteer en route",
    "on_scene": "Volunteer on scene",
    "completed": "Assistance marked complete",
    "cancelled": "Request cancelled",
}

DELIVERY_LABELS = {
    "received": "RECEIVED BY SERVER",
    "accepted": "VOLUNTEER ACCEPTED",
    "acknowledged": "ACKNOWLEDGED",
    "en_route": "VOLUNTEER EN ROUTE",
    "on_scene": "VOLUNTEER ON SCENE",
    "completed": "COMPLETED",
    "cancelled": "CANCELLED",
}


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


class StatusPayload(BaseModel):
    status: str = Field(min_length=3, max_length=30)
    note: str = Field(default="", max_length=300)


def _response(row: sqlite3.Row, *, include_location: bool = True) -> dict[str, Any]:
    payload = {
        "id": row["id"],
        "clientId": row["client_id"],
        "status": row["status"],
        "deliveryStatus": DELIVERY_LABELS.get(row["status"], row["status"].upper()),
        "receivedAt": row["received_at"],
        "updatedAt": row["updated_at"] or row["received_at"],
        "acknowledgedAt": row["acknowledged_at"],
        "acknowledgedBy": row["acknowledged_by"],
        "acceptedAt": row["accepted_at"],
        "assignedVolunteerId": row["assigned_volunteer_id"],
        "assignedVolunteerName": row["assigned_volunteer_name"],
        "isDemo": True,
        "notice": (
            "The backend recorded this SOS. No emergency service, dispatch centre or telephone "
            "call has been made by this demonstration. Call 112 in a real emergency."
        ),
    }
    if include_location:
        payload["location"] = decode_json(row["location"], None)
    return payload


def _linked_request_id(sos_id: str) -> str:
    return f"req-sos-{sos_id[:8]}"


def _create_linked_request(conn, sos_id: str, payload: SosPayload, user: dict) -> None:
    """Create one assistance request per SOS so volunteers can see it."""
    request_id = _linked_request_id(sos_id)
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
            matching_service.normalise_hazard(payload.hazard_type),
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


def _sync_linked_request(
    conn,
    sos_id: str,
    sos_status: str,
    *,
    volunteer_id: str | None = None,
    volunteer_name: str | None = None,
    note: str = "",
) -> None:
    """Keep the assistance-request mirror consistent with the SOS record."""
    request_id = _linked_request_id(sos_id)
    row = conn.execute("SELECT * FROM requests WHERE id = ?", (request_id,)).fetchone()
    if not row:
        return
    request_status = "open" if sos_status == "received" else ("accepted" if sos_status == "acknowledged" else sos_status)
    if request_status not in {"open", "accepted", "en_route", "on_scene", "completed", "declined", "cancelled"}:
        request_status = "open"
    now = iso()
    timeline = decode_json(row["timeline"], [])
    if not isinstance(timeline, list):
        timeline = []
    timeline.append(
        {
            "at": now,
            "label": STATUS_LABELS.get(sos_status, "SOS updated"),
            "note": note or "Synchronised from the SOS workflow. Demonstration only — no real dispatch occurred.",
        }
    )
    if sos_status in {"received", "cancelled"}:
        conn.execute(
            """
            UPDATE requests
            SET status = ?, assigned_volunteer_id = NULL, assigned_volunteer_name = NULL,
                updated_at = ?, timeline = ?
            WHERE id = ?
            """,
            (request_status, now, encode_json(timeline), request_id),
        )
        return
    conn.execute(
        """
        UPDATE requests
        SET status = ?, assigned_volunteer_id = COALESCE(?, assigned_volunteer_id),
            assigned_volunteer_name = COALESCE(?, assigned_volunteer_name),
            updated_at = ?, timeline = ?
        WHERE id = ?
        """,
        (request_status, volunteer_id, volunteer_name, now, encode_json(timeline), request_id),
    )


def _volunteer_or_403(conn, user: dict) -> sqlite3.Row:
    volunteer = matching_service.get_volunteer(conn, user)
    if not volunteer:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No volunteer profile is linked to this account.",
        )
    if volunteer["verification"] != "verified":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified volunteers can receive operational SOS requests.",
        )
    return volunteer


def _load_sos(conn, sos_id: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM sos WHERE id = ? OR client_id = ?", (sos_id, sos_id)).fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="SOS record not found.")
    return row


def _notify_requester(conn, row: sqlite3.Row, title: str, body: str) -> None:
    matching_service.notify_user(
        conn,
        row["user_id"],
        "sos_update",
        title,
        body,
        ref_type="sos",
        ref_id=row["id"],
        href="/app/sos",
    )


def _area(row: sqlite3.Row) -> str:
    location = matching_service.parse_location(row["location"])
    area = ", ".join(part for part in (location.get("district"), location.get("state")) if part)
    return area or location.get("name") or "Approximate area not provided"


def _inbox_item(row: sqlite3.Row, volunteer: sqlite3.Row, explanation: dict[str, Any]) -> dict[str, Any]:
    """Minimum-necessary view for a matched responder.

    Precise coordinates, contact details and the emergency profile are only
    included after this volunteer is assigned *and* the requester consented to
    location sharing. Everyone else gets an approximate area only.
    """
    assigned = row["assigned_volunteer_id"] == volunteer["id"]
    consent = bool(row["consent_location"])
    location = matching_service.parse_location(row["location"])
    item = {
        "id": row["id"],
        "hazardType": matching_service.normalise_hazard(row["hazard_type"]),
        "severity": row["severity"],
        "people": row["people"],
        "need": row["need"],
        "requestTime": row["created_at_client"] or row["received_at"],
        "receivedAt": row["received_at"],
        "status": row["status"],
        "area": _area(row),
        "locationName": location.get("name") or _area(row),
        "distanceKm": explanation["distanceKm"],
        "matchReason": explanation["reason"],
        "skillsRelevant": explanation["skills"],
        "assigned": assigned,
        "assignedToMe": assigned,
        "locationConsent": consent,
        "approximate": not (assigned and consent),
        "canAccept": row["status"] == "received" and not row["assigned_volunteer_id"],
        "isDemo": True,
    }
    if assigned:
        item["contactName"] = row["contact_name"]
        if consent:
            item["contactPhone"] = row["contact_phone"]
            item["lat"] = location.get("lat")
            item["lon"] = location.get("lon")
    return item


@router.post("", status_code=status.HTTP_201_CREATED)
def create_sos(payload: SosPayload, user: dict = Depends(current_user)):
    client_id = payload.client_id.strip()
    hazard = matching_service.normalise_hazard(payload.hazard_type)
    now = iso()
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM sos WHERE client_id = ?", (client_id,)).fetchone()
        if existing:
            return {**_response(existing), "duplicate": True, "matchedVolunteers": 0, "notifiedVolunteers": 0}

        sos_id = f"sos-{uuid.uuid4().hex[:12]}"
        try:
            conn.execute(
                """
                INSERT INTO sos
                    (id, client_id, user_id, hazard_type, severity, people, need, notes, contact_name,
                     contact_phone, consent_location, location, profile_snapshot, status,
                     created_at_client, received_at, acknowledged_at, acknowledged_by,
                     assigned_volunteer_id, assigned_volunteer_name, accepted_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?, NULL, NULL,
                        NULL, NULL, NULL, ?)
                """,
                (
                    sos_id,
                    client_id,
                    user["id"],
                    hazard,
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
                    now,
                ),
            )
        except sqlite3.IntegrityError:
            # Concurrent retry: return the row that won the race.
            conn.rollback()
            existing = conn.execute("SELECT * FROM sos WHERE client_id = ?", (client_id,)).fetchone()
            if not existing:
                raise
            return {**_response(existing), "duplicate": True, "matchedVolunteers": 0, "notifiedVolunteers": 0}

        _create_linked_request(conn, sos_id, payload, user)
        row = conn.execute("SELECT * FROM sos WHERE id = ?", (sos_id,)).fetchone()
        matches = matching_service.matching_volunteers(conn, row)
        notified = matching_service.notify_matches(conn, row)
    return {**_response(row), "matchedVolunteers": len(matches), "notifiedVolunteers": notified}


@router.get("")
def list_sos(user: dict = Depends(current_user)):
    with db_session() as conn:
        if user["role"] == "admin":
            rows = conn.execute("SELECT * FROM sos ORDER BY received_at DESC").fetchall()
        elif user["role"] == "volunteer":
            # A volunteer only sees their own requests and records assigned to
            # them. The operational inbox endpoint handles matched requests.
            rows = conn.execute(
                "SELECT * FROM sos WHERE user_id = ? OR assigned_volunteer_id = ? ORDER BY received_at DESC",
                (user["id"], user.get("volunteerId") or ""),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM sos WHERE user_id = ? ORDER BY received_at DESC",
                (user["id"],),
            ).fetchall()

        payload = []
        for row in rows:
            record = sos_dict(row)
            if user["role"] == "volunteer" and row["user_id"] != user["id"]:
                # An assigned responder only gets precise coordinates/contact
                # when the requester consented. The emergency profile is never
                # exposed through this list endpoint.
                record["profileSnapshot"] = None
                if not row["consent_location"]:
                    record["location"] = None
                    record["contactPhone"] = ""
            payload.append(record)
    return {
        "sos": payload,
        "meta": {
            "isDemo": True,
            "delivery": "backend record only",
            "notifications": "in-app polling only; no push/SMS/email/telephone provider configured",
        },
    }


@router.get("/inbox")
def sos_inbox(user: dict = Depends(require_volunteer)):
    with db_session() as conn:
        volunteer = matching_service.get_volunteer(conn, user)
        if user["role"] == "admin" and not volunteer:
            rows = conn.execute(
                "SELECT * FROM sos WHERE status IN ('received','accepted','acknowledged','en_route','on_scene') "
                "ORDER BY received_at DESC"
            ).fetchall()
            items = [
                {
                    "id": row["id"],
                    "hazardType": matching_service.normalise_hazard(row["hazard_type"]),
                    "severity": row["severity"],
                    "people": row["people"],
                    "need": row["need"],
                    "requestTime": row["created_at_client"] or row["received_at"],
                    "receivedAt": row["received_at"],
                    "status": row["status"],
                    "area": _area(row),
                    "locationName": matching_service.parse_location(row["location"]).get("name") or _area(row),
                    "distanceKm": None,
                    "matchReason": "Administrator view",
                    "skillsRelevant": matching_service.relevant_skills(row["hazard_type"]),
                    "assigned": bool(row["assigned_volunteer_id"]),
                    "assignedToMe": False,
                    "locationConsent": bool(row["consent_location"]),
                    "approximate": False,
                    "canAccept": False,
                    "assignedVolunteerName": row["assigned_volunteer_name"],
                    "isDemo": True,
                }
                for row in rows
            ]
            return {"items": items, "meta": {"isDemo": True, "role": "admin", "polling": True}}

        if not volunteer:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No volunteer profile is linked to this account.",
            )
        if volunteer["verification"] != "verified":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only verified volunteers receive operational requests. Your verification is pending or suspended.",
            )

        rows = conn.execute(
            "SELECT * FROM sos WHERE status IN ('received','accepted','acknowledged','en_route','on_scene') "
            "ORDER BY received_at DESC"
        ).fetchall()
        items = []
        for row in rows:
            explanation = matching_service.match_sos(conn, row, volunteer)
            if explanation:
                items.append(_inbox_item(row, volunteer, explanation))
        items.sort(key=lambda item: (item["assignedToMe"], item["receivedAt"]), reverse=True)
    return {
        "items": items,
        "meta": {
            "isDemo": True,
            "volunteerId": volunteer["id"],
            "polling": True,
            "privacy": "Approximate area only until assigned and the requester consents to location sharing.",
            "notifications": "in-app polling only",
        },
    }


@router.post("/{sos_id}/accept")
def accept_sos(sos_id: str, user: dict = Depends(require_volunteer)):
    with db_session() as conn:
        volunteer = _volunteer_or_403(conn, user)
        row = _load_sos(conn, sos_id)
        if row["status"] in {"completed", "cancelled"}:
            raise HTTPException(status_code=409, detail="This SOS is already closed.")
        if row["assigned_volunteer_id"] and row["assigned_volunteer_id"] != volunteer["id"]:
            raise HTTPException(status_code=409, detail="Another volunteer has already accepted this request.")
        if matching_service.has_declined(conn, row["id"], volunteer["id"]):
            raise HTTPException(status_code=409, detail="You declined this request earlier. It cannot be re-accepted from this account.")
        now = iso()
        conn.execute(
            """
            UPDATE sos SET status = 'accepted', assigned_volunteer_id = ?, assigned_volunteer_name = ?,
                accepted_at = ?, updated_at = ? WHERE id = ?
            """,
            (volunteer["id"], volunteer["name"], now, now, row["id"]),
        )
        matching_service.record_response(conn, row["id"], volunteer["id"], "accepted", "Volunteer accepted the request.")
        _sync_linked_request(
            conn,
            row["id"],
            "accepted",
            volunteer_id=volunteer["id"],
            volunteer_name=volunteer["name"],
            note=f"Accepted by {volunteer['name']} in the demonstration volunteer portal.",
        )
        _notify_requester(
            conn,
            row,
            "A volunteer accepted your SOS",
            f"{volunteer['name']} accepted your {matching_service.normalise_hazard(row['hazard_type'])} SOS. "
            "This is an in-app demonstration update, not a guarantee that help is on the way.",
        )
        updated = conn.execute("SELECT * FROM sos WHERE id = ?", (row["id"],)).fetchone()
    return {**_response(updated), "assigned": True}


@router.post("/{sos_id}/decline")
def decline_sos(sos_id: str, user: dict = Depends(require_volunteer)):
    with db_session() as conn:
        volunteer = _volunteer_or_403(conn, user)
        row = _load_sos(conn, sos_id)
        matching_service.record_response(conn, row["id"], volunteer["id"], "declined", "Volunteer declined the request.")
        now = iso()
        if row["assigned_volunteer_id"] == volunteer["id"]:
            conn.execute(
                """
                UPDATE sos SET status = 'received', assigned_volunteer_id = NULL,
                    assigned_volunteer_name = NULL, accepted_at = NULL, updated_at = ?
                WHERE id = ?
                """,
                (now, row["id"]),
            )
            _sync_linked_request(
                conn,
                row["id"],
                "received",
                note=f"Declined by {volunteer['name']}; returned to the demonstration queue.",
            )
        conn.execute("UPDATE sos SET updated_at = ? WHERE id = ?", (now, row["id"]))
    return {"declined": True, "sosId": row["id"], "message": "The request was removed from your inbox."}


@router.post("/{sos_id}/acknowledge")
def acknowledge_sos(sos_id: str, user: dict = Depends(require_volunteer)):
    with db_session() as conn:
        volunteer = _volunteer_or_403(conn, user)
        row = _load_sos(conn, sos_id)
        if row["status"] == "acknowledged" and row["assigned_volunteer_id"] in (None, volunteer["id"]):
            return {**_response(row), "duplicate": True}
        if row["assigned_volunteer_id"] and row["assigned_volunteer_id"] != volunteer["id"]:
            raise HTTPException(status_code=409, detail="This request is assigned to another volunteer.")
        now = iso()
        conn.execute(
            """
            UPDATE sos SET status = 'acknowledged', acknowledged_at = ?, acknowledged_by = ?,
                assigned_volunteer_id = COALESCE(assigned_volunteer_id, ?),
                assigned_volunteer_name = COALESCE(assigned_volunteer_name, ?),
                accepted_at = COALESCE(accepted_at, ?), updated_at = ?
            WHERE id = ?
            """,
            (now, volunteer["name"], volunteer["id"], volunteer["name"], now, now, row["id"]),
        )
        matching_service.record_response(conn, row["id"], volunteer["id"], "acknowledged", "Volunteer acknowledged the request.")
        _sync_linked_request(
            conn,
            row["id"],
            "acknowledged",
            volunteer_id=volunteer["id"],
            volunteer_name=volunteer["name"],
            note=f"Acknowledged by {volunteer['name']} in the demonstration portal.",
        )
        _notify_requester(
            conn,
            row,
            "Your SOS was acknowledged",
            f"{volunteer['name']} acknowledged your request in the demonstration workspace. "
            "No emergency service has been contacted.",
        )
        updated = conn.execute("SELECT * FROM sos WHERE id = ?", (row["id"],)).fetchone()
    return {**_response(updated), "duplicate": False}


@router.post("/{sos_id}/status")
def update_sos_status(sos_id: str, payload: StatusPayload, user: dict = Depends(require_volunteer)):
    if payload.status not in RESPONDER_STATUSES:
        raise HTTPException(status_code=422, detail="Status must be en_route, on_scene, completed or cancelled.")
    with db_session() as conn:
        volunteer = matching_service.get_volunteer(conn, user)
        row = _load_sos(conn, sos_id)
        is_admin = user["role"] == "admin"
        if not is_admin:
            if not volunteer or volunteer["verification"] != "verified":
                raise HTTPException(status_code=403, detail="Only verified volunteers can update an SOS.")
            if row["assigned_volunteer_id"] != volunteer["id"]:
                raise HTTPException(status_code=403, detail="Only the assigned volunteer can update this SOS.")
        now = iso()
        conn.execute(
            "UPDATE sos SET status = ?, acknowledged_at = COALESCE(acknowledged_at, ?), updated_at = ? WHERE id = ?",
            (payload.status, now, now, row["id"]),
        )
        _sync_linked_request(
            conn,
            row["id"],
            payload.status,
            volunteer_id=volunteer["id"] if volunteer else None,
            volunteer_name=volunteer["name"] if volunteer else None,
            note=payload.note or f"Status updated to {STATUS_LABELS.get(payload.status, payload.status)}.",
        )
        _notify_requester(
            conn,
            row,
            STATUS_LABELS.get(payload.status, "SOS update"),
            payload.note or f"Your SOS status is now: {STATUS_LABELS.get(payload.status, payload.status)}.",
        )
        updated = conn.execute("SELECT * FROM sos WHERE id = ?", (row["id"],)).fetchone()
    return _response(updated)


@router.post("/{sos_id}/cancel")
def cancel_sos(sos_id: str, user: dict = Depends(current_user)):
    with db_session() as conn:
        row = _load_sos(conn, sos_id)
        if row["user_id"] != user["id"] and user["role"] != "admin":
            raise HTTPException(status_code=403, detail="Only the requester or an administrator can cancel this SOS.")
        if row["status"] == "completed":
            raise HTTPException(status_code=409, detail="A completed SOS cannot be cancelled.")
        now = iso()
        conn.execute("UPDATE sos SET status = 'cancelled', updated_at = ? WHERE id = ?", (now, row["id"]))
        _sync_linked_request(conn, row["id"], "cancelled", note="Cancelled by the requester in the demonstration app.")
        if row["assigned_volunteer_id"]:
            volunteer_row = conn.execute(
                "SELECT user_id FROM volunteers WHERE id = ?",
                (row["assigned_volunteer_id"],),
            ).fetchone()
            if volunteer_row and volunteer_row["user_id"]:
                matching_service.notify_user(
                    conn,
                    volunteer_row["user_id"],
                    "sos_cancelled",
                    "SOS cancelled by the requester",
                    "An SOS assigned to you was cancelled. No further action is needed.",
                    ref_type="sos",
                    ref_id=row["id"],
                    href="/app/volunteers?tab=inbox",
                )
        updated = conn.execute("SELECT * FROM sos WHERE id = ?", (row["id"],)).fetchone()
    return _response(updated)
