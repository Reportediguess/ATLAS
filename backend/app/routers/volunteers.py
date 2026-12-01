"""Volunteer directory endpoint with transparent distance ranking."""

from __future__ import annotations

import math

from fastapi import APIRouter, Query

from ..db import db_session
from ..serializers import volunteer_dict

router = APIRouter(tags=["volunteers"])


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return round(2 * radius * math.asin(math.sqrt(a)), 1)


@router.get("/volunteers")
def volunteers(
    lat: float | None = Query(None, ge=-90, le=90),
    lon: float | None = Query(None, ge=-180, le=180),
    skill: str | None = Query(None, max_length=60),
    availability: str | None = Query(None, max_length=30),
    limit: int = Query(50, ge=1, le=200),
):
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM volunteers ORDER BY name").fetchall()

    items = [volunteer_dict(row) for row in rows]
    if skill:
        needle = skill.strip().lower()
        items = [v for v in items if any(needle == s.lower() for s in v["skills"])]
    if availability:
        needle = availability.strip().lower()
        if needle == "available":
            items = [v for v in items if v["availability"] == "available"]
        elif needle == "unavailable":
            items = [v for v in items if v["availability"] != "available"]

    if lat is not None and lon is not None:
        for v in items:
            v["distanceKm"] = _haversine_km(lat, lon, v["lat"], v["lon"])
            v["withinRadius"] = v["distanceKm"] <= (v.get("responseRadiusKm") or 30)
        items.sort(key=lambda v: (v["distanceKm"], -len(v.get("skills") or [])))
    else:
        for v in items:
            v["distanceKm"] = None
            v["withinRadius"] = None

    return {
        "volunteers": items[:limit],
        "meta": {
            "count": len(items[:limit]),
            "total": len(items),
            "isDemo": True,
            "matching": "Straight-line haversine distance plus optional skill filter. Not a validated dispatch model.",
            "notice": "All volunteer profiles are fictional demonstration records. No real person is contacted or tracked.",
        },
    }
