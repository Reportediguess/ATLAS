"""Assistance request workflow endpoints."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from ..db import db_session, encode_json
from ..deps import current_user
from ..serializers import request_dict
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


@router.get("")
def list_requests(user: dict = Depends(current_user)):
    with db_session() as conn:
        if user["role"] == "admin":
            rows = conn.execute("SELECT * FROM requests ORDER BY created_at DESC").fetchall()
        elif user["role"] == "volunteer":
            rows = conn.execute(
                """
                SELECT * FROM requests
                WHERE status = 'open' OR user_id = ? OR assigned_volunteer_id = ?
                ORDER BY created_at DESC
                """,
                (user["id"], user.get("volunteerId") or ""),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM requests WHERE user_id = ? ORDER BY created_at DESC",
                (user["id"],),
            ).fetchall()
    return {"requests": [request_dict(r) for r in rows]}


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
                 contact_consent, contact_phone, source, assigned_volunteer_id, assigned_volunteer_name,
                 created_at, updated_at, is_demo, timeline)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, 1, ?)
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
                payload.contactPhone,
                payload.source,
                now,
                now,
                encode_json(timeline),
            ),
        )
        row = _fetch(conn, request_id)
    return request_dict(row)


@router.patch("/{request_id}")
def update_request(request_id: str, payload: UpdateRequestPayload, user: dict = Depends(current_user)):
    with db_session() as conn:
        row = _fetch(conn, request_id)
        owner_id = row["user_id"]
        is_owner = owner_id == user["id"]
        is_admin = user["role"] == "admin"
        is_volunteer = user["role"] == "volunteer"

        patch: dict[str, Any] = {}
        timeline_label = payload.timelineLabel
        timeline_note = payload.timelineNote

        if payload.status is not None:
            if payload.status not in ALLOWED_STATUS:
                raise HTTPException(status_code=422, detail="Invalid request status.")
            # Role rules: volunteer actions versus requester cancellation.
            if payload.status == "cancelled":
                if not (is_owner or is_admin):
                    raise HTTPException(status_code=403, detail="Only the requester or an administrator can cancel this request.")
            elif payload.status == "declined":
                if not (is_volunteer or is_admin):
                    raise HTTPException(status_code=403, detail="Only volunteers can decline a request.")
            else:
                if not (is_volunteer or is_admin):
                    raise HTTPException(status_code=403, detail="Only volunteers can change the response status.")
            patch["status"] = payload.status
            timeline_label = timeline_label or STATUS_LABELS[payload.status]

        if payload.assignedVolunteerId is not None or payload.assignedVolunteerName is not None:
            if not (is_volunteer or is_admin):
                raise HTTPException(status_code=403, detail="Only volunteers can be assigned to a request.")
            patch["assigned_volunteer_id"] = payload.assignedVolunteerId
            patch["assigned_volunteer_name"] = payload.assignedVolunteerName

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
        import json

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
        row = _fetch(conn, request_id)
    return request_dict(row)


@router.get("/{request_id}")
def get_request(request_id: str, user: dict = Depends(current_user)):
    with db_session() as conn:
        row = _fetch(conn, request_id)
    if user["role"] == "user" and row["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="You do not have permission to view this request.")
    return request_dict(row)
