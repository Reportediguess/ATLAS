"""Server-side authorization rules for SOS and emergency requests.

Everything here runs on the backend before a response is built. The frontend
never decides who may see a field. The two central ideas are:

* a **viewer relation** for a record — owner, admin, assigned responder,
  eligible-but-unassigned volunteer, or none;
* a **consent decision** per sensitive category on the SOS record itself.

A previously assigned volunteer loses access as soon as consent is revoked,
because every read re-evaluates the stored consent flags.
"""

from __future__ import annotations

import sqlite3
from typing import Any

from fastapi import HTTPException, status

from ..db import decode_json
from . import matching_service
from .audit import log_denial

OWNER = "owner"
ADMIN = "admin"
ASSIGNED = "assigned"
VOLUNTEER = "volunteer"
NONE = "none"


def row_get(row: sqlite3.Row, key: str, default: Any = None) -> Any:
    """Tolerant column access so an old, unmigrated row never crashes a request."""
    try:
        return row[key]
    except (IndexError, KeyError):
        return default


def volunteer_row(conn: sqlite3.Connection, user: dict[str, Any]) -> sqlite3.Row | None:
    return matching_service.get_volunteer(conn, user)


def volunteer_identity(conn: sqlite3.Connection, user: dict[str, Any]) -> str | None:
    row = volunteer_row(conn, user)
    return row["id"] if row else None


def sos_consents(row: sqlite3.Row) -> dict[str, Any]:
    """Per-category consent. Categories are independent and never inferred."""
    return {
        "location": bool(row_get(row, "consent_location", 0)),
        "contact": bool(row_get(row, "consent_contact", 0)),
        "medical": bool(row_get(row, "consent_medical", 0)),
        "locationUpdatedAt": row_get(row, "consent_location_at"),
        "contactUpdatedAt": row_get(row, "consent_contact_at"),
        "medicalUpdatedAt": row_get(row, "consent_medical_at"),
        "updatedAt": row_get(row, "consent_updated_at"),
    }


def sos_relation(conn: sqlite3.Connection, user: dict[str, Any], row: sqlite3.Row) -> str:
    """Classify how ``user`` relates to one SOS record.

    Owner is checked first: an administrator who submitted their own SOS is
    still the owner. Unassigned volunteers are a distinct relation because they
    must not receive any private field, only the inbox summary.
    """
    if row["user_id"] == user["id"]:
        return OWNER
    if user["role"] == "admin":
        return ADMIN
    volunteer = volunteer_row(conn, user)
    if not volunteer:
        return NONE
    if row["assigned_volunteer_id"] and row["assigned_volunteer_id"] == volunteer["id"]:
        return ASSIGNED
    if volunteer["verification"] == "verified":
        return VOLUNTEER
    return NONE


def request_relation(
    conn: sqlite3.Connection,
    user: dict[str, Any],
    row: sqlite3.Row,
) -> str:
    if row["user_id"] == user["id"]:
        return OWNER
    if user["role"] == "admin":
        return ADMIN
    volunteer = volunteer_row(conn, user)
    if not volunteer:
        return NONE
    if row["assigned_volunteer_id"] and row["assigned_volunteer_id"] == volunteer["id"]:
        return ASSIGNED
    if volunteer["verification"] == "verified" and row["status"] == "open" and not row["assigned_volunteer_id"]:
        return VOLUNTEER
    return NONE


def filtered_profile(row: sqlite3.Row) -> dict[str, Any] | None:
    """Return the medical profile only when medical consent exists.

    Emergency-contact fields inside the snapshot are additional contact data,
    so they are stripped unless contact consent also exists.
    """
    consents = sos_consents(row)
    if not consents["medical"]:
        return None
    profile = decode_json(row_get(row, "profile_snapshot", None), None)
    if not isinstance(profile, dict):
        return None
    if not consents["contact"]:
        profile = {
            key: value
            for key, value in profile.items()
            if key not in {"emergencyContactName", "emergencyContactPhone"}
        }
    return profile


def require_verified_volunteer(conn: sqlite3.Connection, user: dict[str, Any]) -> sqlite3.Row:
    """Operational actions require a real, approved volunteer profile."""
    volunteer = volunteer_row(conn, user)
    if not volunteer:
        log_denial(
            conn,
            actor=user,
            action="volunteer.verify",
            resource_type="volunteer",
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No approved volunteer profile is linked to this account.",
        )
    if volunteer["verification"] != "verified":
        log_denial(
            conn,
            actor=user,
            action="volunteer.verify",
            resource_type="volunteer",
            resource_id=volunteer["id"],
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your volunteer profile is pending or was not approved. Only verified volunteers can act on requests.",
        )
    return volunteer


def require_eligible_volunteer(conn: sqlite3.Connection, user: dict[str, Any]) -> sqlite3.Row:
    volunteer = require_verified_volunteer(conn, user)
    if volunteer["availability"] != "available":
        log_denial(
            conn,
            actor=user,
            action="volunteer.eligibility",
            resource_type="volunteer",
            resource_id=volunteer["id"],
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Set your volunteer availability to available before accepting a request.",
        )
    return volunteer
