"""Open-Meteo geocoding proxy.

The frontend location picker searches the curated reference catalogue locally and
this endpoint for places that are not in it. Results are cached in-process so a
user typing a query does not generate a provider request per keystroke. Failures
are returned as an empty result set with a machine-readable reason; the frontend
then keeps the curated catalogue available.
"""

from __future__ import annotations

import asyncio
import copy
import time
from typing import Any

import httpx

from ..config import (
    GEOCODE_CACHE_SECONDS,
    OPEN_METEO_ATTRIBUTION,
    OPEN_METEO_GEOCODING_BASE,
    OPEN_METEO_URL,
    WEATHER_TIMEOUT_SECONDS,
)

# Small fallback climatology so the clearly-labelled synthetic generator still
# works for a searched place when the backend is offline. Live responses do not
# use these values.
DEFAULT_CLIMATE = {
    "tempMean": 26.0,
    "tempAmp": 6.0,
    "humidity": 65,
    "rainBase": 3.0,
    "windBase": 10,
}


def _map_result(item: dict[str, Any]) -> dict[str, Any] | None:
    try:
        lat = float(item["latitude"])
        lon = float(item["longitude"])
    except (KeyError, TypeError, ValueError):
        return None
    name = str(item.get("name") or "").strip()
    if not name:
        return None
    admin1 = str(item.get("admin1") or "").strip()
    admin2 = str(item.get("admin2") or "").strip()
    country = str(item.get("country") or "").strip()
    country_code = str(item.get("country_code") or "").upper()
    population = item.get("population")
    try:
        population = int(population) if population is not None else None
    except (TypeError, ValueError):
        population = None
    try:
        elevation = float(item["elevation"]) if item.get("elevation") is not None else 0.0
    except (TypeError, ValueError):
        elevation = 0.0
    return {
        "id": f"geo-{item.get('id') or f'{lat:.4f}-{lon:.4f}'}",
        "name": name,
        "state": admin1,
        "district": admin2 or admin1 or country,
        "country": country,
        "countryCode": country_code,
        "lat": round(lat, 4),
        "lon": round(lon, 4),
        "elevation": elevation,
        "region": "Geocoding",
        "coastal": False,
        "population": population,
        "climate": "Searched place · approximate coordinates",
        "custom": False,
        "geocoded": True,
        **DEFAULT_CLIMATE,
    }


def map_geocode_payload(payload: dict[str, Any]) -> list[dict[str, Any]]:
    """Map a provider payload to the location shape used by the frontend."""
    raw = payload.get("results") or []
    mapped = [mapped for item in raw if (mapped := _map_result(item))]
    # Prefer Indian results for this deployment, while still allowing a global
    # place to be selected when there is no Indian match.
    india = [item for item in mapped if item.get("countryCode") == "IN"]
    return india or mapped


_CACHE: dict[str, dict[str, Any]] = {}
_CACHE_LOCK = asyncio.Lock()


def _key(query: str, count: int) -> str:
    return f"{query.strip().lower()}|{count}"


def clear_geocode_cache() -> None:
    _CACHE.clear()


def _cached(key: str) -> dict[str, Any] | None:
    entry = _CACHE.get(key)
    if not entry:
        return None
    if entry["expiresAt"] <= time.monotonic():
        _CACHE.pop(key, None)
        return None
    payload = copy.deepcopy(entry["payload"])
    payload["meta"]["cache"] = {
        "hit": True,
        "ttlSeconds": GEOCODE_CACHE_SECONDS,
        "ageSeconds": max(0, round(time.monotonic() - entry["storedAt"])),
    }
    return payload


async def _provider_search(client: httpx.AsyncClient, name: str, count: int, country_code: str | None) -> dict[str, Any]:
    params: dict[str, Any] = {
        "name": name,
        "count": max(1, min(int(count), 50)),
        "language": "en",
        "format": "json",
    }
    if country_code:
        params["countryCode"] = country_code
    response = await client.get(f"{OPEN_METEO_GEOCODING_BASE}/search", params=params)
    response.raise_for_status()
    return response.json()


async def search_geocode(query: str, count: int = 8) -> dict[str, Any]:
    cleaned = " ".join(query.split())
    key = _key(cleaned, count)
    cached = _cached(key)
    if cached:
        return cached

    meta: dict[str, Any] = {
        "provider": "open-meteo-geocoding",
        "attribution": OPEN_METEO_ATTRIBUTION,
        "attributionUrl": OPEN_METEO_URL,
        "cache": {"hit": False, "ttlSeconds": GEOCODE_CACHE_SECONDS},
        "error": None,
    }
    try:
        async with httpx.AsyncClient(timeout=WEATHER_TIMEOUT_SECONDS) as client:
            # ATLAS is India-focused. Try an India-only search first so a query
            # like "Kerala" does not return a similarly named place in Finland.
            data = await _provider_search(client, cleaned, max(count * 3, 20), "IN")
            results = map_geocode_payload(data)
            if not results:
                # Fall back to a worldwide search so other places remain usable.
                data = await _provider_search(client, cleaned, count, None)
                results = map_geocode_payload(data)
            results = results[: max(1, min(int(count), 20))]
        payload = {"query": cleaned, "results": results, "meta": meta}
        async with _CACHE_LOCK:
            _CACHE[key] = {
                "storedAt": time.monotonic(),
                "expiresAt": time.monotonic() + GEOCODE_CACHE_SECONDS,
                "payload": copy.deepcopy(payload),
            }
        return payload
    except Exception as exc:  # network, provider or parsing failure
        meta["error"] = f"Open-Meteo geocoding request failed ({type(exc).__name__})."
        return {"query": cleaned, "results": [], "meta": meta}
