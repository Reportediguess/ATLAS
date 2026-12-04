"""Weather endpoint (synthetic by default, optional Open-Meteo)."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from ..services.weather_service import get_weather

router = APIRouter(tags=["weather"])


@router.get("/weather")
async def weather(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    location_id: str = Query("custom", max_length=80),
    name: str = Query("Selected location", max_length=120),
    state: str = Query("", max_length=120),
    refresh: bool = Query(False),
):
    if not name.strip():
        raise HTTPException(status_code=422, detail="A location name is required.")
    return await get_weather(
        lat=lat,
        lon=lon,
        name=name.strip(),
        state=state.strip(),
        location_id=location_id.strip() or "custom",
        refresh=refresh,
    )
