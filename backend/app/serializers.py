"""Row-to-response serializers shared by the routers."""

from __future__ import annotations

import sqlite3
from typing import Any

from .db import decode_json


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


def request_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "code": row["code"],
        "userId": row["user_id"],
        "requesterName": row["requester_name"],
        "requesterEmail": row["requester_email"],
        "type": row["type"],
        "severity": row["severity"],
        "status": row["status"],
        "need": row["need"],
        "notes": row["notes"],
        "people": row["people"],
        "skillsRequired": decode_json(row["skills_required"], []),
        "lat": row["lat"],
        "lon": row["lon"],
        "locationName": row["location_name"],
        "district": row["district"],
        "state": row["state"],
        "locationPrecision": row["location_precision"],
        "contactConsent": bool(row["contact_consent"]),
        "contactPhone": row["contact_phone"],
        "source": row["source"],
        "assignedVolunteerId": row["assigned_volunteer_id"],
        "assignedVolunteerName": row["assigned_volunteer_name"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "isDemo": bool(row["is_demo"]),
        "timeline": decode_json(row["timeline"], []),
    }


def sos_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "clientId": row["client_id"],
        "userId": row["user_id"],
        "hazardType": row["hazard_type"],
        "severity": row["severity"],
        "people": row["people"],
        "need": row["need"],
        "notes": row["notes"],
        "contactName": row["contact_name"],
        "contactPhone": row["contact_phone"],
        "consentLocation": bool(row["consent_location"]),
        "location": decode_json(row["location"], None),
        "profileSnapshot": decode_json(row["profile_snapshot"], None),
        "status": row["status"],
        "assignedVolunteerId": row["assigned_volunteer_id"],
        "assignedVolunteerName": row["assigned_volunteer_name"],
        "createdAtClient": row["created_at_client"],
        "receivedAt": row["received_at"],
        "acknowledgedAt": row["acknowledged_at"],
        "acknowledgedBy": row["acknowledged_by"],
        "acceptedAt": row["accepted_at"],
        "updatedAt": row["updated_at"] or row["received_at"],
        "isDemo": True,
    }
