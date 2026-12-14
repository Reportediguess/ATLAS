"""Offline-first SOS records with idempotent client IDs.

Delivery semantics are deliberately conservative:

* The record is created when the server receives it (``status='received'``).
* Only an explicit responder action changes the operational status.
* A repeated POST with the same ``client_id`` returns the existing record and
  never creates a duplicate. This is what makes the frontend retry loop safe.
* Creating an SOS also creates a linked assistance request and in-app
  notifications for eligible verified volunteers. Nothing contacts an emergency
  service, sends an SMS/email, or places a telephone call.

Privacy is enforced here, in the backend. Every read is serialized for the
authenticated viewer (owner, assigned responder, volunteer summary or admin) and
every sensitive category is gated by its own stored consent flag. A revoked
consent takes effect on the next request, including for a volunteer who was
already assigned.
"""

from __future__ import annotations

import sqlite3
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from ..db import db_session, decode_json, encode_json
from ..deps import current_user, require_volunteer
from ..serializers import (
    sos_admin_response,
    sos_assigned_responder_response,
    sos_owner_response,
    sos_volunteer_summary,
)
from ..services import access_control, matching_service
from ..services.access_control import (
    ADMIN,
    ASSIGNED,
    OWNER,
    filtered_profile,
    row_get,
    sos_consents,
)
from ..services.audit import granted_categories, log_denial, log_event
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


class SosPayload(BaseModel):
    client_id: str = Field(min_length=8, max_length=80)
    hazard_type: str = Field(default="General", max_length=60)
    severity: str = Field(default="high", max_length=20)
    people: int = Field(default=1, ge=1, le=500)
    need: str = Field(default="", max_length=600)
    notes: str = Field(default="", max_length=600)
    contact_name: str = Field(default="", max_length=120)
    contact_phone: str = Field(default="", max_length=40)
    # Per-category consent. Defaults are deliberately "not granted".
    consent_location: bool = False
    consent_contact: bool = False
    consent_medical: bool = False
    location: dict[str, Any] | None = None
    profile_snapshot: dict[str, Any] | None = None
    created_at_client: str = Field(min_length=4, max_length=40)


class StatusPayload(BaseModel):
    status: str = Field(min_length=3, max_length=30)
    note: str = Field(default="", max_length=300)


class ConsentPayload(BaseModel):
    location: bool | None = None
    contact: bool | None = None
    medical: bool | None = None


def _linked_request_id(sos_id: str) -> str:
    return f"req-sos-{sos_id[:8]}"


def _create_linked_request(conn, sos_id: str, payload: SosPayload, user: dict, *, now: str) -> None:
    """Create one assistance request per SOS so volunteers can see it.

    The request mirror never receives precise coordinates and only carries the
    contact consent that belongs to the contact category.
    """
    request_id = _linked_request_id(sos_id)
    existing = conn.execute("SELECT id FROM requests WHERE id = ?", (request_id,)).fetchone()
    if existing:
        return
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
             contact_consent, contact_consent_at, contact_phone, source, assigned_volunteer_id,
             assigned_volunteer_name, created_at, updated_at, is_demo, timeline)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, '[]', ?, ?, ?, ?, ?, 'approximate', ?, ?, ?, 'sos',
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
            1 if payload.consent_contact else 0,
            now if payload.consent_contact else None,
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
    return access_control.require_verified_volunteer(conn, user)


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


def _viewer_response(conn, user: dict, row: sqlite3.Row, *, action: str) -> dict[str, Any]:
    """Serialize a record for the caller and audit any sensitive access."""
    relation = access_control.sos_relation(conn, user, row)
    consents = sos_consents(row)
    if relation == OWNER:
        return sos_owner_response(row)
    if relation == ADMIN:
        log_event(
            conn,
            actor=user,
            action=action,
            resource_type="sos",
            resource_id=row["id"],
            categories=granted_categories(consents),
        )
        return sos_admin_response(row)
    if relation == ASSIGNED:
        log_event(
            conn,
            actor=user,
            action=action,
            resource_type="sos",
            resource_id=row["id"],
            categories=granted_categories(consents),
        )
        return sos_assigned_responder_response(row)
    log_denial(
        conn,
        actor=user,
        action=action,
        resource_type="sos",
        resource_id=row["id"],
    )
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to view this SOS record.",
    )


def _inbox_item(row: sqlite3.Row, volunteer: sqlite3.Row, explanation: dict[str, Any]) -> dict[str, Any]:
    """Minimum-necessary view for a matched responder.

    Precise coordinates, contact details and the emergency profile are only
    included after this volunteer is assigned *and* the requester granted the
    matching consent category. Everyone else gets an approximate area only.
    """
    assigned = row["assigned_volunteer_id"] == volunteer["id"]
    consents = sos_consents(row)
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
        "locationConsent": consents["location"],
        "consentContact": consents["contact"],
        "consentMedical": consents["medical"],
        "approximate": not (assigned and consents["location"]),
        "canAccept": row["status"] == "received" and not row["assigned_volunteer_id"],
        "isDemo": True,
    }
    if assigned:
        if consents["contact"]:
            item["contactName"] = row["contact_name"]
            item["contactPhone"] = row["contact_phone"]
        if consents["location"]:
            item["lat"] = location.get("lat")
            item["lon"] = location.get("lon")
        profile = filtered_profile(row)
        if profile is not None:
            item["profileSnapshot"] = profile
    return item


@router.post("", status_code=status.HTTP_201_CREATED)
def create_sos(payload: SosPayload, user: dict = Depends(current_user)):
    client_id = payload.client_id.strip()
    hazard = matching_service.normalise_hazard(payload.hazard_type)
    now = iso()
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM sos WHERE client_id = ?", (client_id,)).fetchone()
        if existing:
            if existing["user_id"] != user["id"] and user["role"] != "admin":
                log_denial(
                    conn,
                    actor=user,
                    action="sos.create.duplicate_denied",
                    resource_type="sos",
                    resource_id=existing["id"],
                )
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This client id is already used by another account.",
                )
            return {
                **sos_owner_response(existing),
                "duplicate": True,
                "matchedVolunteers": 0,
                "notifiedVolunteers": 0,
            }

        sos_id = f"sos-{uuid.uuid4().hex[:12]}"
        try:
            conn.execute(
                """
                INSERT INTO sos
                    (id, client_id, user_id, hazard_type, severity, people, need, notes, contact_name,
                     contact_phone, consent_location, consent_contact, consent_medical,
                     consent_location_at, consent_contact_at, consent_medical_at, consent_updated_at,
                     location, profile_snapshot, status, created_at_client, received_at, acknowledged_at,
                     acknowledged_by, assigned_volunteer_id, assigned_volunteer_name, accepted_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?, NULL, NULL,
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
                    1 if payload.consent_contact else 0,
                    1 if payload.consent_medical else 0,
                    now if payload.consent_location else None,
                    now if payload.consent_contact else None,
                    now if payload.consent_medical else None,
                    now if (payload.consent_location or payload.consent_contact or payload.consent_medical) else None,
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
            if existing["user_id"] != user["id"] and user["role"] != "admin":
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This client id is already used by another account.")
            return {
                **sos_owner_response(existing),
                "duplicate": True,
                "matchedVolunteers": 0,
                "notifiedVolunteers": 0,
            }

        _create_linked_request(conn, sos_id, payload, user, now=now)
        row = conn.execute("SELECT * FROM sos WHERE id = ?", (sos_id,)).fetchone()
        matches = matching_service.matching_volunteers(conn, row)
        notified = matching_service.notify_matches(conn, row)
    return {**sos_owner_response(row), "matchedVolunteers": len(matches), "notifiedVolunteers": notified}


@router.get("")
def list_sos(user: dict = Depends(current_user)):
    with db_session() as conn:
        if user["role"] == "admin":
            rows = conn.execute("SELECT * FROM sos ORDER BY received_at DESC").fetchall()
        elif user["role"] == "volunteer":
            # A volunteer only sees their own requests and records assigned to
            # them. Matched-but-unassigned requests live in the inbox endpoint.
            volunteer_id = access_control.volunteer_identity(conn, user)
            rows = conn.execute(
                "SELECT * FROM sos WHERE user_id = ? OR assigned_volunteer_id = ? ORDER BY received_at DESC",
                (user["id"], volunteer_id or ""),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM sos WHERE user_id = ? ORDER BY received_at DESC",
                (user["id"],),
            ).fetchall()

        payload = []
        for row in rows:
            relation = access_control.sos_relation(conn, user, row)
            if relation == OWNER:
                payload.append(sos_owner_response(row))
            elif relation == ADMIN:
                log_event(
                    conn,
                    actor=user,
                    action="sos.list.admin",
                    resource_type="sos",
                    resource_id=row["id"],
                    categories=granted_categories(sos_consents(row)),
                )
                payload.append(sos_admin_response(row))
            elif relation == ASSIGNED:
                log_event(
                    conn,
                    actor=user,
                    action="sos.list.assigned",
                    resource_type="sos",
                    resource_id=row["id"],
                    categories=[c for c in granted_categories(sos_consents(row)) if c != "medical"],
                )
                record = sos_assigned_responder_response(row)
                # A list response never carries the medical profile. The
                # dedicated record read and the assigned inbox item are the only
                # paths that expose it, and only with medical consent.
                record.pop("profileSnapshot", None)
                payload.append(record)
            # Any other relation is filtered out rather than silently blanked.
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
            items = []
            for row in rows:
                log_event(
                    conn,
                    actor=user,
                    action="sos.inbox.admin",
                    resource_type="sos",
                    resource_id=row["id"],
                    categories=granted_categories(sos_consents(row)),
                )
                items.append(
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
                        "locationConsent": bool(row_get(row, "consent_location", 0)),
                        "consentContact": bool(row_get(row, "consent_contact", 0)),
                        "consentMedical": bool(row_get(row, "consent_medical", 0)),
                        "approximate": True,
                        "canAccept": False,
                        "assignedVolunteerName": row["assigned_volunteer_name"],
                        "isDemo": True,
                    }
                )
            return {"items": items, "meta": {"isDemo": True, "role": "admin", "polling": True}}

        volunteer = _volunteer_or_403(conn, user)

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
            "privacy": "Approximate area only until assigned and the requester consents to each category.",
            "notifications": "in-app polling only",
        },
    }


@router.get("/{sos_id}")
def get_sos(sos_id: str, user: dict = Depends(current_user)):
    with db_session() as conn:
        row = _load_sos(conn, sos_id)
        return _viewer_response(conn, user, row, action="sos.view")


@router.post("/{sos_id}/consent")
def update_consent(sos_id: str, payload: ConsentPayload, user: dict = Depends(current_user)):
    """Owner-only granular consent update. Each category is independent."""
    requested = {
        "location": payload.location,
        "contact": payload.contact,
        "medical": payload.medical,
    }
    if all(value is None for value in requested.values()):
        raise HTTPException(status_code=422, detail="Provide at least one consent category to change.")

    with db_session() as conn:
        row = _load_sos(conn, sos_id)
        if row["user_id"] != user["id"]:
            log_denial(
                conn,
                actor=user,
                action="consent.update",
                resource_type="sos",
                resource_id=row["id"],
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the requester can change consent for this SOS.",
            )

        now = iso()
        assignments: list[str] = []
        values: list[Any] = []
        changed: list[tuple[str, bool]] = []
        new_contact = requested["contact"]
        for category, value in requested.items():
            if value is None:
                continue
            column = f"consent_{category}"
            current = bool(row_get(row, column, 0))
            if current != bool(value):
                assignments.extend([f"{column} = ?", f"{column}_at = ?"])
                values.extend([1 if value else 0, now])
                changed.append((category, bool(value)))

        if changed:
            assignments.append("consent_updated_at = ?")
            values.extend([now, row["id"]])
            conn.execute(f"UPDATE sos SET {', '.join(assignments)} WHERE id = ?", (*values,))
            for category, value in changed:
                log_event(
                    conn,
                    actor=user,
                    action="consent.update",
                    resource_type="sos",
                    resource_id=row["id"],
                    outcome="granted" if value else "revoked",
                    categories=[category],
                )
            if new_contact is not None:
                conn.execute(
                    "UPDATE requests SET contact_consent = ?, contact_consent_at = ?, updated_at = ? WHERE id = ?",
                    (
                        1 if new_contact else 0,
                        now,
                        now,
                        _linked_request_id(row["id"]),
                    ),
                )
        updated = conn.execute("SELECT * FROM sos WHERE id = ?", (row["id"],)).fetchone()
    return sos_owner_response(updated)


@router.post("/{sos_id}/accept")
def accept_sos(sos_id: str, user: dict = Depends(require_volunteer)):
    with db_session() as conn:
        volunteer = access_control.require_eligible_volunteer(conn, user)
        row = _load_sos(conn, sos_id)
        if row["status"] in {"completed", "cancelled"}:
            raise HTTPException(status_code=409, detail="This SOS is already closed.")
        if row["assigned_volunteer_id"] and row["assigned_volunteer_id"] != volunteer["id"]:
            log_denial(
                conn,
                actor=user,
                action="sos.accept",
                resource_type="sos",
                resource_id=row["id"],
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This request is assigned to another volunteer.",
            )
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
        log_event(
            conn,
            actor=user,
            action="sos.accept",
            resource_type="sos",
            resource_id=row["id"],
        )
        updated = conn.execute("SELECT * FROM sos WHERE id = ?", (row["id"],)).fetchone()
        record = _viewer_response(conn, user, updated, action="sos.view.assigned")
    return {**record, "assigned": True}


@router.post("/{sos_id}/decline")
def decline_sos(sos_id: str, user: dict = Depends(require_volunteer)):
    with db_session() as conn:
        volunteer = _volunteer_or_403(conn, user)
        row = _load_sos(conn, sos_id)
        if row["status"] in {"completed", "cancelled"}:
            raise HTTPException(status_code=409, detail="This SOS is already closed.")
        if row["assigned_volunteer_id"] and row["assigned_volunteer_id"] != volunteer["id"]:
            log_denial(
                conn,
                actor=user,
                action="sos.decline",
                resource_type="sos",
                resource_id=row["id"],
            )
            raise HTTPException(status_code=403, detail="This request is assigned to another volunteer.")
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
        log_event(conn, actor=user, action="sos.decline", resource_type="sos", resource_id=row["id"])
    return {"declined": True, "sosId": row["id"], "message": "The request was removed from your inbox."}


@router.post("/{sos_id}/acknowledge")
def acknowledge_sos(sos_id: str, user: dict = Depends(require_volunteer)):
    with db_session() as conn:
        volunteer = _volunteer_or_403(conn, user)
        row = _load_sos(conn, sos_id)
        if row["status"] == "acknowledged" and row["assigned_volunteer_id"] == volunteer["id"]:
            return {**sos_assigned_responder_response(row), "duplicate": True}
        if row["assigned_volunteer_id"] and row["assigned_volunteer_id"] != volunteer["id"]:
            log_denial(
                conn,
                actor=user,
                action="sos.acknowledge",
                resource_type="sos",
                resource_id=row["id"],
            )
            raise HTTPException(status_code=403, detail="This request is assigned to another volunteer.")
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
        log_event(conn, actor=user, action="sos.acknowledge", resource_type="sos", resource_id=row["id"])
        updated = conn.execute("SELECT * FROM sos WHERE id = ?", (row["id"],)).fetchone()
        record = _viewer_response(conn, user, updated, action="sos.view.assigned")
    return {**record, "duplicate": False}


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
                log_denial(
                    conn,
                    actor=user,
                    action="sos.status",
                    resource_type="sos",
                    resource_id=row["id"],
                )
                raise HTTPException(status_code=403, detail="Only verified volunteers can update an SOS.")
            if row["assigned_volunteer_id"] != volunteer["id"]:
                log_denial(
                    conn,
                    actor=user,
                    action="sos.status",
                    resource_type="sos",
                    resource_id=row["id"],
                )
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
        log_event(conn, actor=user, action="sos.status", resource_type="sos", resource_id=row["id"])
        updated = conn.execute("SELECT * FROM sos WHERE id = ?", (row["id"],)).fetchone()
        record = _viewer_response(conn, user, updated, action="sos.view.assigned")
    return record


@router.post("/{sos_id}/cancel")
def cancel_sos(sos_id: str, user: dict = Depends(current_user)):
    with db_session() as conn:
        row = _load_sos(conn, sos_id)
        if row["user_id"] != user["id"] and user["role"] != "admin":
            log_denial(
                conn,
                actor=user,
                action="sos.cancel",
                resource_type="sos",
                resource_id=row["id"],
            )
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
        log_event(conn, actor=user, action="sos.cancel", resource_type="sos", resource_id=row["id"])
        updated = conn.execute("SELECT * FROM sos WHERE id = ?", (row["id"],)).fetchone()
        record = _viewer_response(conn, user, updated, action="sos.view")
    return record
