"""Hazard risk index endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Query

from ..services.risk_service import compute_all_risks, risk_meta
from ..services.weather_service import get_weather

router = APIRouter(tags=["risk"])


@router.get("/risk")
async def risk(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    location_id: str = Query("custom", max_length=80),
    name: str = Query("Selected location", max_length=120),
    state: str = Query("", max_length=120),
    elevation: float = Query(50, ge=-100, le=9000),
    coastal: bool = Query(False),
):
    weather = await get_weather(
        lat=lat,
        lon=lon,
        name=name.strip() or "Selected location",
        state=state.strip(),
        location_id=location_id.strip() or "custom",
    )
    location = {
        "id": location_id,
        "name": name,
        "state": state,
        "lat": lat,
        "lon": lon,
        "elevation": elevation,
        "coastal": coastal,
    }
    return {
        "risks": compute_all_risks(weather, location),
        "meta": {
            **risk_meta(),
            "dataMode": weather.get("meta", {}).get("dataMode", "demo"),
            "isSynthetic": weather.get("meta", {}).get("isSynthetic", True),
            "generatedAt": weather.get("meta", {}).get("generatedAt"),
        },
    }
