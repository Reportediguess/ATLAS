"""Idempotent demonstration seed data.

All accounts and records are fictional. Passwords are hashed with scrypt at seed
time. The demo password can be overridden with ATLAS_DEMO_PASSWORD.
"""

from __future__ import annotations

import sqlite3
from datetime import timedelta

from .config import DEMO_PASSWORD
from .db import encode_json
from .security import hash_password
from .utils import iso, utcnow

DEMO_ACCOUNTS = [
    {
        "id": "u-user",
        "name": "Aarav Mehta",
        "email": "demo.user@atlas.ai",
        "role": "user",
        "phone": "+91 ••••• 21044",
        "language": "en",
        "home_location_id": "mumbai",
    },
    {
        "id": "u-volunteer",
        "name": "Priya Nair",
        "email": "demo.volunteer@atlas.ai",
        "role": "volunteer",
        "phone": "+91 ••••• 41027",
        "language": "en",
        "home_location_id": "kochi",
    },
    {
        "id": "u-admin",
        "name": "ATLAS Operations",
        "email": "demo.admin@atlas.ai",
        "role": "admin",
        "phone": "+91 ••••• 00000",
        "language": "en",
        "home_location_id": "delhi",
    },
]

VOLUNTEERS = [
    {
        "id": "vol-priya",
        "user_id": "u-volunteer",
        "name": "Priya Nair",
        "city": "Kochi",
        "district": "Ernakulam",
        "state": "Kerala",
        "lat": 9.98,
        "lon": 76.28,
        "verification": "verified",
        "verification_note": "ID and first-aid certificate verified (demo).",
        "availability": "available",
        "skills": ["First Aid", "Flood Response", "Psychological First Aid", "Translation"],
        "languages": ["Malayalam", "English", "Hindi"],
        "completed_missions": 14,
        "rating": 4.8,
        "joined": "2024-03-12",
        "response_radius_km": 35,
        "phone_masked": "+91 ••••• 41027",
    },
    {
        "id": "vol-arjun",
        "user_id": "u-vol-arjun",
        "name": "Arjun Deshmukh",
        "city": "Mumbai",
        "district": "Mumbai Suburban",
        "state": "Maharashtra",
        "lat": 19.12,
        "lon": 72.88,
        "verification": "verified",
        "verification_note": "Community responder ID verified (demo).",
        "availability": "available",
        "skills": ["Search & Rescue", "Flood Response", "Boat Operations", "First Aid"],
        "languages": ["Marathi", "Hindi", "English"],
        "completed_missions": 22,
        "rating": 4.9,
        "joined": "2023-08-04",
        "response_radius_km": 25,
        "phone_masked": "+91 ••••• 88214",
    },
    {
        "id": "vol-fatima",
        "user_id": "u-vol-fatima",
        "name": "Fatima Sheikh",
        "city": "Hyderabad",
        "district": "Hyderabad",
        "state": "Telangana",
        "lat": 17.4,
        "lon": 78.49,
        "verification": "verified",
        "verification_note": "Medical volunteer credentials verified (demo).",
        "availability": "busy",
        "skills": ["Medical Support", "First Aid", "Logistics"],
        "languages": ["Telugu", "Hindi", "English", "Urdu"],
        "completed_missions": 31,
        "rating": 4.7,
        "joined": "2023-01-19",
        "response_radius_km": 30,
        "phone_masked": "+91 ••••• 03942",
    },
    {
        "id": "vol-tenzin",
        "user_id": "u-vol-tenzin",
        "name": "Tenzin Dorje",
        "city": "Gangtok",
        "district": "Gangtok",
        "state": "Sikkim",
        "lat": 27.34,
        "lon": 88.61,
        "verification": "verified",
        "verification_note": "Mountain rescue training verified (demo).",
        "availability": "available",
        "skills": ["Search & Rescue", "Drone Mapping", "First Aid", "Logistics"],
        "languages": ["Nepali", "Hindi", "English"],
        "completed_missions": 9,
        "rating": 4.8,
        "joined": "2024-06-02",
        "response_radius_km": 40,
        "phone_masked": "+91 ••••• 77106",
    },
    {
        "id": "vol-meera",
        "user_id": "u-vol-meera",
        "name": "Meera Iyer",
        "city": "Chennai",
        "district": "Chennai",
        "state": "Tamil Nadu",
        "lat": 13.08,
        "lon": 80.27,
        "verification": "pending",
        "verification_note": "Training certificate awaiting review (demo).",
        "availability": "available",
        "skills": ["First Aid", "Translation", "Logistics"],
        "languages": ["Tamil", "English", "Hindi"],
        "completed_missions": 0,
        "rating": None,
        "joined": "2026-10-18",
        "response_radius_km": 20,
        "phone_masked": "+91 ••••• 30018",
    },
    {
        "id": "vol-rohan",
        "user_id": "u-vol-rohan",
        "name": "Rohan Das",
        "city": "Guwahati",
        "district": "Kamrup Metropolitan",
        "state": "Assam",
        "lat": 26.14,
        "lon": 91.74,
        "verification": "verified",
        "verification_note": "Flood response training verified (demo).",
        "availability": "available",
        "skills": ["Flood Response", "Boat Operations", "Ham Radio", "First Aid"],
        "languages": ["Assamese", "Bengali", "Hindi", "English"],
        "completed_missions": 18,
        "rating": 4.9,
        "joined": "2023-05-27",
        "response_radius_km": 45,
        "phone_masked": "+91 ••••• 90277",
    },
    {
        "id": "vol-kavya",
        "user_id": "u-vol-kavya",
        "name": "Kavya Reddy",
        "city": "Bengaluru",
        "district": "Bengaluru Urban",
        "state": "Karnataka",
        "lat": 12.97,
        "lon": 77.59,
        "verification": "verified",
        "verification_note": "Shelter management certification (demo).",
        "availability": "offline",
        "skills": ["Cyclone Shelter Management", "Logistics", "First Aid"],
        "languages": ["Kannada", "Telugu", "English"],
        "completed_missions": 12,
        "rating": 4.6,
        "joined": "2024-02-11",
        "response_radius_km": 30,
        "phone_masked": "+91 ••••• 11935",
    },
    {
        "id": "vol-imran",
        "user_id": "u-vol-imran",
        "name": "Imran Khan",
        "city": "Lucknow",
        "district": "Lucknow",
        "state": "Uttar Pradesh",
        "lat": 26.85,
        "lon": 80.95,
        "verification": "suspended",
        "verification_note": "Credentials expired — renewal required (demo).",
        "availability": "unavailable",
        "skills": ["First Aid", "Fire Safety"],
        "languages": ["Hindi", "Urdu", "English"],
        "completed_missions": 4,
        "rating": 4.2,
        "joined": "2025-01-07",
        "response_radius_km": 20,
        "phone_masked": "+91 ••••• 77420",
    },
]

REQUEST_SEED = [
    {
        "id": "req-srv-3101",
        "code": "REQ-3101",
        "user_id": "u-user",
        "requester_name": "Aarav Mehta",
        "requester_email": "demo.user@atlas.ai",
        "type": "Flood",
        "severity": "high",
        "status": "open",
        "need": "Ground-floor flat is flooding. Two adults and one child need safe evacuation to higher ground.",
        "notes": "Road outside is under about 40 cm of water.",
        "people": 3,
        "skills_required": ["Flood Response", "First Aid"],
        "lat": 19.107,
        "lon": 72.837,
        "location_name": "Andheri West, Mumbai",
        "district": "Mumbai Suburban",
        "state": "Maharashtra",
        "location_precision": "approximate",
        "contact_consent": 1,
        "contact_phone": "",
        "source": "sos",
        "minutes_ago": 26,
    },
    {
        "id": "req-srv-3102",
        "code": "REQ-3102",
        "user_id": "u-sunita",
        "requester_name": "Sunita Rao",
        "requester_email": "sunita.rao@example.invalid",
        "type": "Medical",
        "severity": "critical",
        "status": "open",
        "need": "Insulin and clean drinking water needed for an elderly diabetic person. Pharmacy nearby is closed.",
        "notes": "Third floor, lift is not working.",
        "people": 2,
        "skills_required": ["Medical Support", "Logistics"],
        "lat": 9.97,
        "lon": 76.28,
        "location_name": "Fort Kochi, Kochi",
        "district": "Ernakulam",
        "state": "Kerala",
        "location_precision": "approximate",
        "contact_consent": 1,
        "contact_phone": "",
        "source": "assistance",
        "minutes_ago": 42,
    },
]


def seed_database(conn: sqlite3.Connection) -> None:
    now = utcnow()
    password_hash = hash_password(DEMO_PASSWORD)

    for account in DEMO_ACCOUNTS:
        conn.execute(
            """
            INSERT OR IGNORE INTO users
                (id, name, email, password_hash, role, phone, language, home_location_id, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                account["id"],
                account["name"],
                account["email"],
                password_hash,
                account["role"],
                account["phone"],
                account["language"],
                account["home_location_id"],
                iso(now),
            ),
        )

    for volunteer in VOLUNTEERS:
        conn.execute(
            """
            INSERT OR IGNORE INTO volunteers
                (id, user_id, name, city, district, state, lat, lon, verification,
                 verification_note, availability, skills, languages, completed_missions,
                 rating, joined, response_radius_km, phone_masked)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                volunteer["id"],
                volunteer["user_id"],
                volunteer["name"],
                volunteer["city"],
                volunteer["district"],
                volunteer["state"],
                volunteer["lat"],
                volunteer["lon"],
                volunteer["verification"],
                volunteer["verification_note"],
                volunteer["availability"],
                encode_json(volunteer["skills"]),
                encode_json(volunteer["languages"]),
                volunteer["completed_missions"],
                volunteer["rating"],
                volunteer["joined"],
                volunteer["response_radius_km"],
                volunteer["phone_masked"],
            ),
        )

    for request in REQUEST_SEED:
        created = now - timedelta(minutes=request["minutes_ago"])
        conn.execute(
            """
            INSERT OR IGNORE INTO requests
                (id, code, user_id, requester_name, requester_email, type, severity, status,
                 need, notes, people, skills_required, lat, lon, location_name, district, state,
                 location_precision, contact_consent, contact_phone, source,
                 assigned_volunteer_id, assigned_volunteer_name, created_at, updated_at, is_demo, timeline)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, 1, ?)
            """,
            (
                request["id"],
                request["code"],
                request["user_id"],
                request["requester_name"],
                request["requester_email"],
                request["type"],
                request["severity"],
                request["status"],
                request["need"],
                request["notes"],
                request["people"],
                encode_json(request["skills_required"]),
                request["lat"],
                request["lon"],
                request["location_name"],
                request["district"],
                request["state"],
                request["location_precision"],
                request["contact_consent"],
                request["contact_phone"],
                request["source"],
                iso(created),
                iso(created),
                encode_json(
                    [
                        {
                            "at": iso(created),
                            "label": "Request created",
                            "note": "Created in the seeded demonstration workspace.",
                        },
                        {
                            "at": iso(created),
                            "label": "Queued for volunteers",
                            "note": "No real notification is sent by the demonstration backend.",
                        },
                    ]
                ),
            ),
        )
