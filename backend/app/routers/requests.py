"""Assistance request workflow endpoints.

Authorization is enforced against the authenticated user and the real volunteer
record on every read and write. Client-supplied volunteer identifiers are never
trusted: a volunteer may only assign their own approved profile, and the display
name is always taken from the database row.
"""

from __future__ import annotations

import json
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from ..db import db_session, encode_json
from ..deps import current_user
from ..serializers import request_dict
from ..services import access_control, matching_service
from ..services.access_control import ADMIN, ASSIGNED, NONE
from ..services.audit import log_denial, log_event
from ..utils import iso

router = APIRouter(prefix="/requests", tags=["requests"])

ALLOWED_STATUS = {"open", "accepted", "en_route", "on_scene", "completed", "declined", "cancelled"}
ALLOWED_SEVERITY = {"low", "medium", "high", "critical"}
STATUS_LABELS = {
    "open": "Request opened",
    "accepted": "Accepted by volunteer",
    "en_route": "Volunteer en route",
    "on_scene": "Volunteer on scene",
    "completed": "Assistance completed",
    "declined": "Declined by volunteer",
    "cancelled": "Cancelled by requester",
}


class CreateRequestPayload(BaseModel):
    type: str = Field(default="General", max_length=60)
    severity: str = Field(default="medium", max_length=20)
    need: str = Field(min_length=3, max_length=600)
    people: int = Field(default=1, ge=1, le=200)
    skillsRequired: list[str] = Field(default_factory=list, max_length=20)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lon: float | None = Field(default=None, ge=-180, le=180)
    locationName: str = Field(default="", max_length=160)
    district: str = Field(default="", max_length=120)
    state: str = Field(default="", max_length=120)
    locationPrecision: str = Field(default="approximate", max_length=30)
    contactConsent: bool = False
    contactPhone: str = Field(default="", max_length=40)
    source: str = Field(default="assistance", max_length=30)


class UpdateRequestPayload(BaseModel):
    status: str | None = Field(default=None, max_length=30)
    assignedVolunteerId: str | None = Field(default=None, max_length=60)
    assignedVolunteerName: str | None = Field(default=None, max_length=120)
    timelineLabel: str | None = Field(default=None, max_length=120)
    timelineNote: str | None = Field(default=None, max_length=300)


def _fetch(conn, request_id: str):
    row = conn.execute("SELECT * FROM requests WHERE id = ?", (request_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Request not found.")
    return row


def _serialize(conn, user: dict, row) -> dict[str, Any]:
    volunteer_id = access_control.volunteer_identity(conn, user)
    relation = access_control.request_relation(conn, user, row)
    if relation == ASSIGNED:
        log_event(
            conn,
            actor=user,
            action="request.view.assigned",
            resource_type="request",
            resource_id=row["id"],
            categories=["contact"] if row["contact_consent"] else [],
        )
    elif relation == ADMIN:
        log_event(
            conn,
            actor=user,
            action="request.view.admin",
            resource_type="request",
            resource_id=row["id"],
            categories=["contact"] if row["contact_consent"] else [],
        )
    return request_dict(row, viewer=user, volunteer_id=volunteer_id)


def _deny(conn, user: dict, action: str, request_id: str, detail: str) -> None:
    log_denial(
        conn,
        actor=user,
        action=action,
        resource_type="request",
        resource_id=request_id,
    )
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=detail)


@router.get("")
def list_requests(user: dict = Depends(current_user)):
    with db_session() as conn:
        if user["role"] == "admin":
            rows = conn.execute("SELECT * FROM requests ORDER BY created_at DESC").fetchall()
        elif user["role"] == "volunteer":
            volunteer_id = access_control.volunteer_identity(conn, user)
            rows = conn.execute(
                """
                SELECT * FROM requests
                WHERE status = 'open' OR user_id = ? OR assigned_volunteer_id = ?
                ORDER BY created_at DESC
                """,
                (user["id"], volunteer_id or ""),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM requests WHERE user_id = ? ORDER BY created_at DESC",
                (user["id"],),
            ).fetchall()
        return {"requests": [_serialize(conn, user, row) for row in rows]}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_request(payload: CreateRequestPayload, user: dict = Depends(current_user)):
    if payload.severity not in ALLOWED_SEVERITY:
        raise HTTPException(status_code=422, detail="Invalid severity value.")
    now = iso()
    request_id = f"req-{uuid.uuid4().hex[:12]}"
    with db_session() as conn:
        count = conn.execute("SELECT COUNT(*) AS n FROM requests").fetchone()["n"]
        code = f"REQ-{3200 + count + 1}"
        timeline = [
            {"at": now, "label": "Request created", "note": "Assistance request created in the demonstration backend."},
            {"at": now, "label": "Queued for volunteers", "note": "No real notification, dispatch or emergency-service delivery occurs."},
        ]
        conn.execute(
            """
            INSERT INTO requests
                (id, code, user_id, requester_name, requester_email, type, severity, status, need, notes,
                 people, skills_required, lat, lon, location_name, district, state, location_precision,
                 contact_consent, contact_consent_at, contact_phone, source, assigned_volunteer_id,
                 assigned_volunteer_name, created_at, updated_at, is_demo, timeline)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, 1, ?)
            """,
            (
                request_id,
                code,
                user["id"],
                user["name"],
                user["email"],
                payload.type,
                payload.severity,
                payload.need.strip(),
                payload.people,
                encode_json(payload.skillsRequired),
                payload.lat,
                payload.lon,
                payload.locationName,
                payload.district,
                payload.state,
                payload.locationPrecision,
                1 if payload.contactConsent else 0,
                now if payload.contactConsent else None,
                payload.contactPhone,
                payload.source,
                now,
                now,
                encode_json(timeline),
            ),
        )
        row = _fetch(conn, request_id)
        return request_dict(row)


@router.get("/{request_id}")
def get_request(request_id: str, user: dict = Depends(current_user)):
    with db_session() as conn:
        row = _fetch(conn, request_id)
        relation = access_control.request_relation(conn, user, row)
        if relation == NONE:
            _deny(
                conn,
                user,
                "request.view",
                request_id,
                "You do not have permission to view this request.",
            )
        return _serialize(conn, user, row)


@router.patch("/{request_id}")
def update_request(request_id: str, payload: UpdateRequestPayload, user: dict = Depends(current_user)):
    with db_session() as conn:
        row = _fetch(conn, request_id)
        is_owner = row["user_id"] == user["id"]
        is_admin = user["role"] == "admin"
        volunteer = matching_service.get_volunteer(conn, user) if user["role"] == "volunteer" else None
        is_verified = bool(volunteer and volunteer["verification"] == "verified")
        is_assigned_to_caller = bool(volunteer and row["assigned_volunteer_id"] == volunteer["id"])
        is_open_unassigned = row["status"] == "open" and not row["assigned_volunteer_id"]
        is_closed = row["status"] in {"completed", "cancelled"}

        patch: dict[str, Any] = {}
        timeline_label = payload.timelineLabel
        timeline_note = payload.timelineNote
        assigned_self = False

        if payload.status is not None:
            new_status = payload.status
            if new_status not in ALLOWED_STATUS:
                raise HTTPException(status_code=422, detail="Invalid request status.")

            if new_status == "cancelled":
                if not (is_owner or is_admin):
                    _deny(conn, user, "request.cancel", request_id, "Only the requester or an administrator can cancel this request.")
            elif new_status == "declined":
                if not is_admin:
                    if not is_verified:
                        _deny(conn, user, "request.decline", request_id, "Only verified volunteers can decline a request.")
                    if row["assigned_volunteer_id"] not in (None, volunteer["id"]):
                        _deny(conn, user, "request.decline", request_id, "This request is assigned to another volunteer.")
            else:
                if not is_admin:
                    if not is_verified:
                        _deny(
                            conn,
                            user,
                            "request.status",
                            request_id,
                            "Only verified volunteers with an approved profile can change the response status.",
                        )
                    if is_assigned_to_caller:
                        pass
                    elif new_status == "accepted" and is_open_unassigned:
                        assigned_self = True
                    else:
                        _deny(
                            conn,
                            user,
                            "request.status",
                            request_id,
                            "You are not the volunteer assigned to this request.",
                        )
                if new_status in {"accepted", "en_route", "on_scene"} and is_closed:
                    raise HTTPException(status_code=409, detail="This request is already closed.")
            patch["status"] = new_status
            timeline_label = timeline_label or STATUS_LABELS[new_status]

        if payload.assignedVolunteerId is not None:
            target_id = payload.assignedVolunteerId
            if is_admin:
                target = conn.execute("SELECT * FROM volunteers WHERE id = ?", (target_id,)).fetchone()
                if not target:
                    raise HTTPException(status_code=422, detail="Unknown volunteer profile.")
                if target["verification"] != "verified":
                    raise HTTPException(status_code=422, detail="Only verified volunteers can be assigned.")
            else:
                if not is_verified:
                    _deny(
                        conn,
                        user,
                        "request.assign",
                        request_id,
                        "Only verified volunteers can be assigned to a request.",
                    )
                if target_id != volunteer["id"]:
                    _deny(
                        conn,
                        user,
                        "request.assign",
                        request_id,
                        "You can only assign your own volunteer profile.",
                    )
                if row["assigned_volunteer_id"] and row["assigned_volunteer_id"] != volunteer["id"]:
                    _deny(conn, user, "request.assign", request_id, "This request is assigned to another volunteer.")
                if is_closed:
                    raise HTTPException(status_code=409, detail="This request is already closed.")
                if volunteer["availability"] != "available":
                    _deny(
                        conn,
                        user,
                        "request.assign",
                        request_id,
                        "Set your volunteer availability to available before accepting a request.",
                    )
                target = volunteer

            patch["assigned_volunteer_id"] = target["id"]
            # Never trust a client-supplied display name.
            patch["assigned_volunteer_name"] = target["name"]

        elif payload.assignedVolunteerName is not None and not is_admin:
            # A client-supplied name without a validated id is ignored.
            payload.assignedVolunteerName = None

        if assigned_self and volunteer:
            if volunteer["availability"] != "available":
                _deny(
                    conn,
                    user,
                    "request.assign",
                    request_id,
                    "Set your volunteer availability to available before accepting a request.",
                )
            patch.setdefault("assigned_volunteer_id", volunteer["id"])
            patch.setdefault("assigned_volunteer_name", volunteer["name"])

        if not patch:
            raise HTTPException(status_code=422, detail="No supported fields were provided.")

        now = iso()

        assignments = ", ".join(f"{key} = ?" for key in patch)
        values = list(patch.values())
        conn.execute(
            f"UPDATE requests SET {assignments}, updated_at = ? WHERE id = ?",
            (*values, now, request_id),
        )

        raw_timeline = row["timeline"]
        try:
            timeline = json.loads(raw_timeline) if raw_timeline else []
        except (TypeError, ValueError):
            timeline = []
        timeline.append(
            {
                "at": now,
                "label": timeline_label or "Request updated",
                "note": timeline_note or "Demonstration status update in the ATLAS backend. No real dispatch occurred.",
            }
        )
        conn.execute("UPDATE requests SET timeline = ? WHERE id = ?", (encode_json(timeline), request_id))

        action = "request.status"
        if "assigned_volunteer_id" in patch:
            action = "request.assign"
        log_event(conn, actor=user, action=action, resource_type="request", resource_id=request_id)

        row = _fetch(conn, request_id)
        return _serialize(conn, user, row)
