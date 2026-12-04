"""Location search endpoint backed by Open-Meteo geocoding."""

from __future__ import annotations

from fastapi import APIRouter, Query

from ..services.geocode_service import search_geocode

router = APIRouter(tags=["weather"])


@router.get("/geocode")
async def geocode(
    q: str = Query(..., min_length=1, max_length=120),
    count: int = Query(8, ge=1, le=20),
):
    query = " ".join(q.split())
    if len(query) < 2:
        return {
            "query": query,
            "results": [],
            "meta": {
                "provider": "open-meteo-geocoding",
                "error": "Type at least two characters to search.",
                "cache": None,
            },
        }
    return await search_geocode(query, count=count)
