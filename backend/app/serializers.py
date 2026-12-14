"""Row-to-response serializers shared by the routers.

Two rules matter for privacy:

* serializers decide which fields exist in a response, not the routers and never
  the browser;
* sensitive keys are *omitted*, not blanked, when the viewer is not authorised,
  so an unauthorised payload cannot contain the value under any field name.
"""

from __future__ import annotations

import sqlite3
from typing import Any

from .db import decode_json
from .services.access_control import filtered_profile, row_get, sos_consents

# Spec-aligned delivery stages. The stored operational status stays the source
# of truth; this is a stable label the UI and API consumers can rely on.
DELIVERY_STAGE = {
    "received": "AVAILABLE_TO_VOLUNTEERS",
    "accepted": "ACCEPTED",
    "acknowledged": "ACKNOWLEDGED",
    "en_route": "ACCEPTED",
    "on_scene": "ACCEPTED",
    "completed": "COMPLETED",
    "cancelled": "CANCELLED",
}

SOS_NOTICE = (
    "The backend recorded this SOS. No emergency service, dispatch centre or telephone "
    "call has been made by this demonstration. Call 112 in a real emergency."
)

DELIVERY_LABEL = {
    "received": "RECEIVED BY SERVER",
    "accepted": "VOLUNTEER ACCEPTED",
    "acknowledged": "ACKNOWLEDGED",
    "en_route": "VOLUNTEER EN ROUTE",
    "on_scene": "VOLUNTEER ON SCENE",
    "completed": "COMPLETED",
    "cancelled": "CANCELLED",
}


def delivery_stage(status: str | None) -> str:
    return DELIVERY_STAGE.get(str(status or ""), "SENT_TO_SERVER")


def volunteer_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "userId": row["user_id"],
        "name": row["name"],
        "city": row["city"],
        "district": row["district"],
        "state": row["state"],
        "lat": row["lat"],
        "lon": row["lon"],
        "verification": row["verification"],
        "verificationNote": row["verification_note"],
        "availability": row["availability"],
        "skills": decode_json(row["skills"], []),
        "languages": decode_json(row["languages"], []),
        "completedMissions": row["completed_missions"],
        "rating": row["rating"],
        "joined": row["joined"],
        "responseRadiusKm": row["response_radius_km"],
        "phoneMasked": row["phone_masked"],
        "isDemo": True,
    }


# ---------------------------------------------------------------------------
# SOS serializers
# ---------------------------------------------------------------------------


def _sos_base(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "clientId": row["client_id"],
        "hazardType": row["hazard_type"],
        "severity": row["severity"],
        "people": row["people"],
        "need": row["need"],
        "status": row["status"],
        "deliveryStatus": DELIVERY_LABEL.get(row["status"], row["status"].upper()),
        "deliveryStage": delivery_stage(row["status"]),
        "receivedAt": row["received_at"],
        "createdAtClient": row["created_at_client"],
        "updatedAt": row["updated_at"] or row["received_at"],
        "isDemo": True,
        "notice": SOS_NOTICE,
    }


def _area(location: dict[str, Any]) -> str:
    area = ", ".join(str(part) for part in (location.get("district"), location.get("state")) if part)
    return area or location.get("name") or "Approximate area not provided"


def sos_owner_response(row: sqlite3.Row) -> dict[str, Any]:
    """Full record for the requester (and administrators, see below)."""
    consents = sos_consents(row)
    return {
        **_sos_base(row),
        "userId": row["user_id"],
        "notes": row["notes"],
        "contactName": row["contact_name"],
        "contactPhone": row["contact_phone"],
        "consentLocation": consents["location"],
        "consentContact": consents["contact"],
        "consentMedical": consents["medical"],
        "consents": consents,
        "location": decode_json(row["location"], None),
        "profileSnapshot": decode_json(row["profile_snapshot"], None),
        "assignedVolunteerId": row["assigned_volunteer_id"],
        "assignedVolunteerName": row["assigned_volunteer_name"],
        "acknowledgedAt": row["acknowledged_at"],
        "acknowledgedBy": row["acknowledged_by"],
        "acceptedAt": row["accepted_at"],
    }


# Backwards-compatible name used by existing callers.
sos_dict = sos_owner_response


def sos_admin_response(row: sqlite3.Row) -> dict[str, Any]:
    return {**sos_owner_response(row), "adminAccess": True}


def sos_assigned_responder_response(row: sqlite3.Row) -> dict[str, Any]:
    """Minimum-necessary record for the volunteer currently assigned to it.

    Contact fields require contact consent, precise coordinates require location
    consent, and the medical profile requires medical consent. Each is
    independent.
    """
    consents = sos_consents(row)
    location = decode_json(row["location"], None)
    location = location if isinstance(location, dict) else {}
    payload: dict[str, Any] = {
        **_sos_base(row),
        "notes": row["notes"],
        "area": _area(location),
        "locationName": location.get("name") or _area(location),
        "approximate": not consents["location"],
        "consentLocation": consents["location"],
        "consentContact": consents["contact"],
        "consentMedical": consents["medical"],
        "assignedVolunteerId": row["assigned_volunteer_id"],
        "assignedVolunteerName": row["assigned_volunteer_name"],
        "acceptedAt": row["accepted_at"],
        "acknowledgedAt": row["acknowledged_at"],
        "acknowledgedBy": row["acknowledged_by"],
    }
    if consents["contact"]:
        payload["contactName"] = row["contact_name"]
        payload["contactPhone"] = row["contact_phone"]
    if consents["location"]:
        payload["location"] = location
        payload["lat"] = location.get("lat")
        payload["lon"] = location.get("lon")
    profile = filtered_profile(row)
    if profile is not None:
        payload["profileSnapshot"] = profile
    return payload


def sos_volunteer_summary(row: sqlite3.Row) -> dict[str, Any]:
    """Safe summary for an unassigned volunteer. No contact, profile or coords."""
    location = decode_json(row["location"], None)
    location = location if isinstance(location, dict) else {}
    return {
        **_sos_base(row),
        "area": _area(location),
        "locationName": location.get("name") or _area(location),
        "approximate": True,
        "contactShared": False,
        "profileShared": False,
        "locationShared": False,
    }


# ---------------------------------------------------------------------------
# Emergency request serializers
# ---------------------------------------------------------------------------


def _request_common(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "code": row["code"],
        "userId": row["user_id"],
        "requesterName": row["requester_name"],
        "type": row["type"],
        "severity": row["severity"],
        "status": row["status"],
        "need": row["need"],
        "people": row["people"],
        "skillsRequired": decode_json(row["skills_required"], []),
        "locationName": row["location_name"],
        "district": row["district"],
        "state": row["state"],
        "locationPrecision": row["location_precision"],
        "contactConsent": bool(row["contact_consent"]),
        "source": row["source"],
        "assignedVolunteerId": row["assigned_volunteer_id"],
        "assignedVolunteerName": row["assigned_volunteer_name"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "isDemo": bool(row["is_demo"]),
        "timeline": decode_json(row["timeline"], []),
    }


def request_owner_response(row: sqlite3.Row) -> dict[str, Any]:
    return {
        **_request_common(row),
        "requesterEmail": row["requester_email"],
        "notes": row["notes"],
        "lat": row["lat"],
        "lon": row["lon"],
        "contactPhone": row["contact_phone"],
        "contactConsentAt": row_get(row, "contact_consent_at"),
    }


def request_volunteer_response(row: sqlite3.Row, *, assigned: bool) -> dict[str, Any]:
    """Volunteer view. Private keys are omitted unless explicitly authorised.

    * contact details require an assignment **and** the requester's contact
      consent;
    * precise coordinates require an assignment and a request recorded with
      ``exact`` precision;
    * free-text notes are withheld until assignment because they can contain
      medical or access details.
    """
    contact_ok = bool(assigned and row["contact_consent"])
    location_ok = bool(assigned and row["location_precision"] == "exact")
    payload = {
        **_request_common(row),
        "contactShared": contact_ok,
        "locationShared": location_ok,
        "privateDetailsWithheld": not assigned,
    }
    if contact_ok:
        payload["requesterEmail"] = row["requester_email"]
        payload["contactPhone"] = row["contact_phone"]
        payload["notes"] = row["notes"]
    if location_ok:
        payload["lat"] = row["lat"]
        payload["lon"] = row["lon"]
    return payload


def request_dict(
    row: sqlite3.Row,
    *,
    viewer: dict[str, Any] | None = None,
    volunteer_id: str | None = None,
) -> dict[str, Any]:
    """Viewer-aware request serialization.

    ``viewer=None`` means the caller is the owner (used for the create
    response). Administrators receive the full administration view.
    """
    if viewer is None or row["user_id"] == viewer["id"]:
        return request_owner_response(row)
    if viewer["role"] == "admin":
        return {**request_owner_response(row), "adminAccess": True}
    assigned = bool(volunteer_id) and row["assigned_volunteer_id"] == volunteer_id
    return request_volunteer_response(row, assigned=assigned)
