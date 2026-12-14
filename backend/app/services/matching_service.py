"""Verified-volunteer matching for SOS records.

Matching is deliberately conservative and explainable:

* only volunteers whose ``verification`` is ``verified`` and whose
  ``availability`` is ``available`` are eligible;
* location is considered first (response radius, same district or state);
* relevant training is the intersection of the request's hazard skills and the
  volunteer's declared skills;
* a volunteer who already declined a specific SOS is never matched to it again.

The score is a transparent demonstration heuristic, not a dispatch model.
"""

from __future__ import annotations

import math
import sqlite3
import uuid
from typing import Any

from ..db import decode_json, encode_json
from ..utils import iso

ALLOWED_HAZARDS = [
    "General",
    "Flood",
    "Earthquake",
    "Fire",
    "Cyclone",
    "Landslide",
    "Heatwave",
    "Medical",
    "Other",
]

HAZARD_ALIASES = {
    "general": "General",
    "other": "Other",
    "flood": "Flood",
    "flooding": "Flood",
    "water": "Flood",
    "earthquake": "Earthquake",
    "quake": "Earthquake",
    "fire": "Fire",
    "cyclone": "Cyclone",
    "storm": "Cyclone",
    "thunderstorm": "Cyclone",
    "landslide": "Landslide",
    "mudslide": "Landslide",
    "medical": "Medical",
    "health": "Medical",
    "medical emergency": "Medical",
    "heatwave": "Heatwave",
    "heat wave": "Heatwave",
    "heat": "Heatwave",
}

HAZARD_SKILLS = {
    "General": ["First Aid", "Logistics", "Search & Rescue", "Psychological First Aid"],
    "Flood": ["Flood Response", "Boat Operations", "Search & Rescue", "First Aid"],
    "Earthquake": ["Search & Rescue", "First Aid", "Medical Support", "Logistics"],
    "Fire": ["Fire Safety", "First Aid", "Search & Rescue", "Logistics"],
    "Cyclone": ["Cyclone Shelter Management", "Logistics", "First Aid", "Search & Rescue"],
    "Landslide": ["Search & Rescue", "First Aid", "Medical Support", "Logistics"],
    "Heatwave": ["Heatwave Response", "First Aid", "Logistics", "Psychological First Aid"],
    "Medical": ["Medical Support", "First Aid", "Psychological First Aid", "Logistics"],
    "Other": ["First Aid", "Logistics", "Psychological First Aid"],
}

MAX_MATCHES = 8


def normalise_hazard(value: str | None) -> str:
    """Map free-text categories onto the fixed SOS category set."""
    if not value:
        return "General"
    cleaned = str(value).strip()
    if cleaned in ALLOWED_HAZARDS:
        return cleaned
    return HAZARD_ALIASES.get(cleaned.lower(), "Other")


def relevant_skills(hazard: str | None) -> list[str]:
    return list(HAZARD_SKILLS.get(normalise_hazard(hazard), HAZARD_SKILLS["Other"]))


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return round(2 * radius * math.asin(math.sqrt(a)), 1)


def parse_location(raw: Any) -> dict[str, Any]:
    location = decode_json(raw, {}) if not isinstance(raw, dict) else raw
    return location if isinstance(location, dict) else {}


def _coords(location: dict[str, Any]) -> tuple[float, float] | None:
    try:
        return float(location["lat"]), float(location["lon"])
    except (KeyError, TypeError, ValueError):
        return None


def get_volunteer(conn: sqlite3.Connection, user: dict[str, Any]) -> sqlite3.Row | None:
    volunteer_id = user.get("volunteerId")
    if volunteer_id:
        row = conn.execute("SELECT * FROM volunteers WHERE id = ?", (volunteer_id,)).fetchone()
        if row:
            return row
    return conn.execute("SELECT * FROM volunteers WHERE user_id = ?", (user["id"],)).fetchone()


def is_eligible(volunteer: sqlite3.Row) -> bool:
    return volunteer["verification"] == "verified" and volunteer["availability"] == "available"


def has_declined(conn: sqlite3.Connection, sos_id: str, volunteer_id: str) -> bool:
    row = conn.execute(
        "SELECT action FROM sos_responses WHERE sos_id = ? AND volunteer_id = ?",
        (sos_id, volunteer_id),
    ).fetchone()
    return bool(row and row["action"] == "declined")


def match_sos(conn: sqlite3.Connection, sos_row: sqlite3.Row, volunteer: sqlite3.Row) -> dict[str, Any] | None:
    """Return a transparent match explanation, or ``None`` when ineligible."""
    assigned_to = sos_row["assigned_volunteer_id"]
    is_mine = assigned_to == volunteer["id"]
    if not is_mine and not is_eligible(volunteer):
        return None
    if not is_mine and has_declined(conn, sos_row["id"], volunteer["id"]):
        return None

    location = parse_location(sos_row["location"])
    coords = _coords(location)
    distance = None
    within_radius = False
    same_district = False
    same_state = False

    radius = volunteer["response_radius_km"] or 30
    if coords:
        distance = haversine_km(float(volunteer["lat"]), float(volunteer["lon"]), coords[0], coords[1])
        within_radius = distance <= radius
        same_district = bool(
            location.get("district")
            and volunteer["district"]
            and str(location["district"]).strip().lower() == volunteer["district"].strip().lower()
        )
        same_state = bool(
            location.get("state")
            and volunteer["state"]
            and str(location["state"]).strip().lower() == volunteer["state"].strip().lower()
        )

    skills = relevant_skills(sos_row["hazard_type"])
    volunteer_skills = decode_json(volunteer["skills"], [])
    skill_matches = [skill for skill in skills if skill in volunteer_skills]

    # Location gate: nearby, or at least the same district/state. If the request
    # has no coordinates we fall back to a training match only.
    if coords:
        if not (within_radius or same_district or same_state):
            return None
        if not skill_matches and not within_radius:
            return None
    elif not skill_matches:
        return None

    score = len(skill_matches) * 30
    if distance is not None:
        score += max(0, 60 - distance)
    if same_district:
        score += 20
    elif same_state:
        score += 10
    if is_mine:
        score += 1000

    reason_parts = []
    if distance is not None:
        reason_parts.append(f"{distance:.0f} km away")
    if same_district:
        reason_parts.append("same district")
    elif same_state:
        reason_parts.append("same state")
    if skill_matches:
        reason_parts.append(f"training: {', '.join(skill_matches[:3])}")
    if not reason_parts:
        reason_parts.append("verified and available")

    return {
        "volunteerId": volunteer["id"],
        "score": round(score, 1),
        "distanceKm": distance,
        "withinRadius": within_radius,
        "sameDistrict": same_district,
        "sameState": same_state,
        "skills": skill_matches,
        "reason": " · ".join(reason_parts),
        "isAssigned": is_mine,
    }


def matching_volunteers(conn: sqlite3.Connection, sos_row: sqlite3.Row) -> list[tuple[sqlite3.Row, dict[str, Any]]]:
    rows = conn.execute("SELECT * FROM volunteers ORDER BY name").fetchall()
    matches: list[tuple[sqlite3.Row, dict[str, Any]]] = []
    for volunteer in rows:
        explanation = match_sos(conn, sos_row, volunteer)
        if explanation:
            matches.append((volunteer, explanation))
    matches.sort(key=lambda item: item[1]["score"], reverse=True)
    return matches[:MAX_MATCHES]


def notify_matches(conn: sqlite3.Connection, sos_row: sqlite3.Row) -> int:
    """Create idempotent in-app notifications for eligible volunteers."""
    location = parse_location(sos_row["location"])
    area = ", ".join(
        part
        for part in (location.get("district"), location.get("state"))
        if part
    ) or location.get("name") or "an approximate area"
    created = 0
    now = iso()
    for volunteer, explanation in matching_volunteers(conn, sos_row):
        if not volunteer["user_id"]:
            continue
        notification_id = f"ntf-{sos_row['id']}-{volunteer['id']}"
        ownership = "assigned to you" if explanation["isAssigned"] else explanation["reason"]
        body = (
            f"{normalise_hazard(sos_row['hazard_type'])} SOS · {sos_row['people']} "
            f"{'person' if sos_row['people'] == 1 else 'people'} · {area} · {ownership}"
        )
        cursor = conn.execute(
            """
            INSERT OR IGNORE INTO notifications
                (id, user_id, volunteer_id, kind, title, body, ref_type, ref_id, href,
                 read_at, created_at)
            VALUES (?, ?, ?, 'sos_match', ?, ?, 'sos', ?, '/app/volunteers?tab=inbox', NULL, ?)
            """,
            (
                notification_id,
                volunteer["user_id"],
                volunteer["id"],
                "New SOS matching your training and area" if not explanation["isAssigned"] else "SOS assigned to you",
                body,
                sos_row["id"],
                now,
            ),
        )
        created += cursor.rowcount if cursor.rowcount > 0 else 0
    return created


def notify_user(
    conn: sqlite3.Connection,
    user_id: str,
    kind: str,
    title: str,
    body: str,
    ref_type: str | None = None,
    ref_id: str | None = None,
    href: str | None = None,
) -> None:
    """Insert one in-app notification for the requester/admin side."""
    conn.execute(
        """
        INSERT INTO notifications
            (id, user_id, volunteer_id, kind, title, body, ref_type, ref_id, href,
             read_at, created_at)
        VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, NULL, ?)
        """,
        (f"ntf-{uuid.uuid4().hex[:16]}", user_id, kind, title, body, ref_type, ref_id, href, iso()),
    )


def record_response(
    conn: sqlite3.Connection,
    sos_id: str,
    volunteer_id: str,
    action: str,
    note: str = "",
) -> None:
    now = iso()
    conn.execute(
        """
        INSERT INTO sos_responses (sos_id, volunteer_id, action, note, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(sos_id, volunteer_id) DO UPDATE SET
            action = excluded.action,
            note = excluded.note,
            updated_at = excluded.updated_at
        """,
        (sos_id, volunteer_id, action, note, now, now),
    )
