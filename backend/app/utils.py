from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def iso(dt: datetime | None = None) -> str:
    value = dt or utcnow()
    return value.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def iso_hours_from_now(hours: float) -> str:
    return iso(utcnow() + timedelta(hours=hours))


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def as_float(value: Any, fallback: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return fallback


def public_user(row: Any, volunteer_id: str | None = None, volunteer_verification: str | None = None) -> dict[str, Any]:
    role = row["role"]
    labels = {
        "user": "Community member",
        "volunteer": "Verified volunteer",
        "admin": "Operations administrator",
    }
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "role": role,
        "roleLabel": labels.get(role, role),
        "phone": row["phone"] or "",
        "language": row["language"] or "en",
        "homeLocationId": row["home_location_id"] or "mumbai",
        "volunteerId": volunteer_id,
        # None for community members, otherwise "pending" / "verified" / "suspended".
        "volunteerVerification": volunteer_verification,
        "isDemo": True,
        "createdAt": row["created_at"],
    }


def mask_email(email: str) -> str:
    if not email or "@" not in email:
        return ""
    local, domain = email.split("@", 1)
    return f"{local[:1]}***@{domain}"


def round_coords(lat: Any, lon: Any, digits: int = 2) -> tuple[float | None, float | None]:
    try:
        return round(float(lat), digits), round(float(lon), digits)
    except (TypeError, ValueError):
        return None, None
