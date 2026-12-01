"""Curated historical disaster sample."""

from __future__ import annotations

from fastapi import APIRouter, Query

from ..data import DISASTER_META, DISASTER_SAMPLE

router = APIRouter(tags=["disasters"])

SOURCE_CATALOGUE = [
    {
        "name": "NDMA",
        "description": "National Disaster Management Authority public reports and guidelines.",
        "url": "https://ndma.gov.in/",
    },
    {
        "name": "IMD",
        "description": "India Meteorological Department cyclone and weather records.",
        "url": "https://mausam.imd.gov.in/",
    },
    {
        "name": "CWC",
        "description": "Central Water Commission flood forecasts and river data.",
        "url": "https://cwc.gov.in/",
    },
    {
        "name": "State SDMAs",
        "description": "State disaster management authority situation reports.",
        "url": None,
    },
    {
        "name": "USGS",
        "description": "Earthquake magnitude and event catalogue.",
        "url": "https://earthquake.usgs.gov/",
    },
]


@router.get("/disasters")
def disasters(
    type: str | None = Query(None, max_length=60),
    state: str | None = Query(None, max_length=80),
    q: str | None = Query(None, max_length=80),
    limit: int = Query(50, ge=1, le=200),
):
    items = list(DISASTER_SAMPLE)
    if type:
        needle = type.strip().lower()
        items = [e for e in items if needle in e["type"].lower()]
    if state:
        needle = state.strip().lower()
        items = [e for e in items if needle in e["state"].lower()]
    if q:
        needle = q.strip().lower()
        items = [
            e
            for e in items
            if needle in e["name"].lower()
            or needle in e["state"].lower()
            or needle in e["district"].lower()
            or needle in e["type"].lower()
        ]
    items = sorted(items, key=lambda e: e["dateStart"], reverse=True)[:limit]
    return {
        "events": items,
        "sources": SOURCE_CATALOGUE,
        "meta": {
            **DISASTER_META,
            "count": len(items),
            "catalogueSize": len(DISASTER_SAMPLE),
            "note": "Small curated sample served by the backend. The frontend ships a larger offline copy.",
        },
    }
