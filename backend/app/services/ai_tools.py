"""Permission-aware ATLAS tools for the assistant.

Every tool is a plain async function that takes validated arguments and the
authenticated user. Tools never accept a user id from the model: the caller's
identity is supplied by the router. The volunteer/request tool is therefore
scoped to the signed-in account by construction and never returns another
person's precise location, phone number or emergency profile.

Weather, risk, historical and alert data reuse the same services as the rest of
the application, so the assistant cannot invent a parallel data path.
"""

from __future__ import annotations

import json
from typing import Any, Awaitable, Callable

from ..data import ALERT_META, DISASTER_SAMPLE, demo_alerts
from ..db import db_session
from ..services.geocode_service import search_geocode
from ..services.rag_service import retrieve
from ..services.risk_service import EARTHQUAKE_NOTE, RISK_DISCLAIMER, compute_all_risks
from ..services.weather_service import get_weather

MAX_TOOL_RESULT_CHARS = 7000


class ToolError(Exception):
    """A recoverable, user-safe tool failure."""


def _clean(value: Any, limit: int = 160) -> str:
    return " ".join(str(value or "").split())[:limit]


def _coords(args: dict[str, Any]) -> tuple[float, float] | None:
    try:
        lat = float(args["lat"])
        lon = float(args["lon"])
    except (KeyError, TypeError, ValueError):
        return None
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None
    return round(lat, 4), round(lon, 4)


async def _resolve_place(args: dict[str, Any]) -> dict[str, Any]:
    coords = _coords(args)
    name = _clean(args.get("location") or args.get("query"), 120)
    state = _clean(args.get("state"), 120)
    if coords:
        return {
            "id": "tool-custom",
            "name": name or "Selected coordinates",
            "state": state,
            "district": "",
            "lat": coords[0],
            "lon": coords[1],
            "elevation": 50.0,
            "coastal": False,
            "geocoded": False,
        }
    if not name:
        raise ToolError("A place name or latitude/longitude pair is required.")
    result = await search_geocode(f"{name} {state}".strip(), count=1)
    matches = result.get("results") or []
    if not matches:
        raise ToolError(
            f"Could not resolve '{name}'. Try a more specific place name, or provide latitude and longitude."
        )
    place = matches[0]
    return {
        "id": place.get("id") or "tool-geocoded",
        "name": place.get("name") or name,
        "state": place.get("state") or state,
        "district": place.get("district") or "",
        "lat": place.get("lat"),
        "lon": place.get("lon"),
        "elevation": place.get("elevation") or 50.0,
        "coastal": bool(place.get("coastal")),
        "geocoded": True,
        "country": place.get("country") or "",
    }


def _public_place(place: dict[str, Any]) -> dict[str, Any]:
    return {
        "name": place.get("name"),
        "state": place.get("state") or "",
        "district": place.get("district") or "",
        "country": place.get("country") or "",
        "lat": place.get("lat"),
        "lon": place.get("lon"),
        "elevation": place.get("elevation"),
        "geocoded": bool(place.get("geocoded")),
    }


async def _weather(args: dict[str, Any]) -> dict[str, Any]:
    place = await _resolve_place(args)
    weather = await get_weather(
        lat=float(place["lat"]),
        lon=float(place["lon"]),
        name=place["name"],
        state=place["state"],
        location_id=place["id"],
    )
    current = weather.get("current") or {}
    return {
        "location": _public_place(place),
        "dataMode": (weather.get("meta") or {}).get("dataMode"),
        "isSynthetic": bool((weather.get("meta") or {}).get("isSynthetic")),
        "observedAt": (weather.get("meta") or {}).get("observedAt"),
        "provider": (weather.get("meta") or {}).get("provider"),
        "attribution": (weather.get("meta") or {}).get("attribution"),
        "notice": (weather.get("meta") or {}).get("notice"),
        "current": {
            "tempC": current.get("tempC"),
            "feelsLikeC": current.get("feelsLikeC"),
            "condition": current.get("condition"),
            "humidityPct": current.get("humidityPct"),
            "windKph": current.get("windKph"),
            "windDirCompass": current.get("windDirCompass"),
            "gustKph": current.get("gustKph"),
            "pressureHpa": current.get("pressureHpa"),
            "rainfallMm": current.get("rainfallMm"),
            "precipProbPct": current.get("precipProbPct"),
            "cloudCoverPct": current.get("cloudCoverPct"),
            "visibilityKm": current.get("visibilityKm"),
        },
        "sourceNote": "Weather values come from the same ATLAS weather service shown in the dashboard.",
    }


async def _forecast(args: dict[str, Any]) -> dict[str, Any]:
    place = await _resolve_place(args)
    weather = await get_weather(
        lat=float(place["lat"]),
        lon=float(place["lon"]),
        name=place["name"],
        state=place["state"],
        location_id=place["id"],
    )
    try:
        days = max(1, min(int(args.get("days") or 3), 7))
    except (TypeError, ValueError):
        days = 3
    daily = [
        {
            "date": day.get("date"),
            "condition": day.get("condition"),
            "minC": day.get("minC"),
            "maxC": day.get("maxC"),
            "rainfallMm": day.get("rainfallMm"),
            "precipProbPct": day.get("precipProbPct"),
            "windMaxKph": day.get("windMaxKph"),
        }
        for day in (weather.get("daily") or [])[:days]
    ]
    return {
        "location": _public_place(place),
        "dataMode": (weather.get("meta") or {}).get("dataMode"),
        "isSynthetic": bool((weather.get("meta") or {}).get("isSynthetic")),
        "forecast": daily,
        "notice": (weather.get("meta") or {}).get("notice"),
        "sourceNote": "Forecast values are model output, not a guarantee. Follow IMD for official warnings.",
    }


async def _risk(args: dict[str, Any]) -> dict[str, Any]:
    place = await _resolve_place(args)
    weather = await get_weather(
        lat=float(place["lat"]),
        lon=float(place["lon"]),
        name=place["name"],
        state=place["state"],
        location_id=place["id"],
    )
    location = {
        "id": place["id"],
        "name": place["name"],
        "state": place["state"],
        "lat": place["lat"],
        "lon": place["lon"],
        "elevation": float(args.get("elevation") or place.get("elevation") or 50),
        "coastal": bool(args.get("coastal") if args.get("coastal") is not None else place.get("coastal")),
    }
    risks = compute_all_risks(weather, location)
    return {
        "location": _public_place(place),
        "dataMode": (weather.get("meta") or {}).get("dataMode"),
        "isSynthetic": bool((weather.get("meta") or {}).get("isSynthetic")),
        "risks": [
            {
                "hazard": risk.get("hazard"),
                "hazardLabel": risk.get("hazardLabel"),
                "index": risk.get("index"),
                "level": (risk.get("level") or {}).get("label"),
                "coveragePct": risk.get("coveragePct"),
                "isProbability": False,
                "drivers": [
                    {
                        "label": driver.get("label"),
                        "display": driver.get("display"),
                        "score": driver.get("score"),
                        "weight": driver.get("weight"),
                    }
                    for driver in (risk.get("drivers") or [])[:4]
                ],
                "missingInputs": [m.get("label") for m in (risk.get("missingInputs") or [])],
                "summary": risk.get("summary"),
            }
            for risk in risks
        ],
        "disclaimer": RISK_DISCLAIMER,
        "earthquakeNote": EARTHQUAKE_NOTE,
    }


def _historical(args: dict[str, Any]) -> dict[str, Any]:
    query = _clean(args.get("query"), 160).lower()
    hazard = _clean(args.get("hazard"), 60).lower()
    state = _clean(args.get("state"), 80).lower()
    try:
        limit = max(1, min(int(args.get("limit") or 5), 8))
    except (TypeError, ValueError):
        limit = 5

    events = DISASTER_SAMPLE
    if hazard:
        events = [e for e in events if hazard in str(e.get("type", "")).lower()]
    if state:
        events = [e for e in events if state in str(e.get("state", "")).lower()]
    if query:
        events = [
            e
            for e in events
            if query in " ".join(
                str(e.get(key, "")) for key in ("name", "type", "state", "district", "subtitle")
            ).lower()
        ]
    events = events[:limit]
    if not events and query:
        passages = retrieve(query, k=limit, kinds={"history"})
        events = [
            {
                "id": p["id"],
                "name": p["title"],
                "type": "",
                "dateStart": "",
                "dateEnd": "",
                "state": "",
                "district": "",
                "deaths": None,
                "affected": None,
                "severityLabel": "",
                "verification": "",
                "figureNote": "",
                "sources": [{"name": p["source"], "url": p["url"]}],
                "summary": p["text"],
            }
            for p in passages
        ]
    return {
        "events": [
            {
                "id": e.get("id"),
                "name": e.get("name"),
                "type": e.get("type"),
                "dateStart": e.get("dateStart"),
                "dateEnd": e.get("dateEnd"),
                "state": e.get("state"),
                "district": e.get("district"),
                "deaths": e.get("deaths"),
                "affected": e.get("affected"),
                "severityLabel": e.get("severityLabel"),
                "verification": e.get("verification"),
                "figureNote": e.get("figureNote"),
                "sources": e.get("sources") or [],
                "summary": e.get("summary"),
            }
            for e in events
        ],
        "isDemo": True,
        "notice": "Curated historical sample. Reported figures differ between agencies and may be revised.",
    }


def _alerts(args: dict[str, Any]) -> dict[str, Any]:
    hazard = _clean(args.get("hazard"), 60).lower()
    region = _clean(args.get("region"), 120).lower()
    alerts = demo_alerts()
    if hazard:
        alerts = [a for a in alerts if hazard in str(a.get("hazard", "")).lower()]
    if region:
        alerts = [
            a
            for a in alerts
            if region in f"{a.get('region', '')} {' '.join(a.get('areas') or [])}".lower()
        ]
    return {
        "alerts": [
            {
                "title": a.get("title"),
                "hazard": a.get("hazard"),
                "severity": a.get("severity"),
                "region": a.get("region"),
                "areas": a.get("areas") or [],
                "status": a.get("status"),
                "issuedAt": a.get("issuedAt"),
                "validUntil": a.get("validUntil"),
                "instructions": a.get("instructions") or [],
                "sourceName": a.get("sourceName"),
                "isDemo": True,
                "official": False,
            }
            for a in alerts
        ],
        "official": False,
        "isDemo": True,
        "notice": ALERT_META["notice"],
        "disclaimer": ALERT_META["disclaimer"],
    }


def _guidance(args: dict[str, Any]) -> dict[str, Any]:
    topic = _clean(args.get("topic") or args.get("query"), 200)
    if not topic:
        raise ToolError("A preparedness topic is required.")
    passages = retrieve(topic, k=5, kinds={"knowledge"})
    return {
        "topic": topic,
        "passages": [
            {
                "title": p["title"],
                "heading": p["heading"],
                "text": p["text"],
                "source": p["source"],
                "url": p["url"],
            }
            for p in passages
        ],
        "notice": (
            "Bundled preparedness summaries adapted from NDMA/Red Cross public guidance. "
            "They are not an official warning for a specific place or time."
        ),
    }


async def _location(args: dict[str, Any]) -> dict[str, Any]:
    query = _clean(args.get("query") or args.get("location"), 120)
    if not query:
        raise ToolError("A place name is required.")
    result = await search_geocode(query, count=3)
    return {
        "query": query,
        "results": [
            {
                "name": item.get("name"),
                "state": item.get("state"),
                "district": item.get("district"),
                "country": item.get("country"),
                "lat": item.get("lat"),
                "lon": item.get("lon"),
                "elevation": item.get("elevation"),
            }
            for item in (result.get("results") or [])
        ],
        "error": (result.get("meta") or {}).get("error"),
        "notice": "Public geocoding results. These are not the signed-in user's device location.",
    }


def _status(args: dict[str, Any], user: dict[str, Any]) -> dict[str, Any]:
    """Return only the caller's own SOS and assistance records.

    There is no user-id parameter, so the model cannot ask for another person's
    records. Precise coordinates, phone numbers and profile snapshots are
    deliberately omitted.
    """
    with db_session() as conn:
        if user.get("role") == "volunteer" and user.get("volunteerId"):
            sos_rows = conn.execute(
                "SELECT * FROM sos WHERE user_id = ? OR assigned_volunteer_id = ? "
                "ORDER BY received_at DESC LIMIT 20",
                (user["id"], user["volunteerId"]),
            ).fetchall()
            request_rows = conn.execute(
                "SELECT * FROM requests WHERE user_id = ? OR assigned_volunteer_id = ? "
                "ORDER BY created_at DESC LIMIT 20",
                (user["id"], user["volunteerId"]),
            ).fetchall()
        else:
            sos_rows = conn.execute(
                "SELECT * FROM sos WHERE user_id = ? ORDER BY received_at DESC LIMIT 20",
                (user["id"],),
            ).fetchall()
            request_rows = conn.execute(
                "SELECT * FROM requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 20",
                (user["id"],),
            ).fetchall()

    def sos_item(row) -> dict[str, Any]:
        location = json.loads(row["location"]) if row["location"] else {}
        if not isinstance(location, dict):
            location = {}
        area = ", ".join(part for part in (location.get("district"), location.get("state")) if part)
        return {
            "reference": row["id"][:12],
            "hazard": row["hazard_type"],
            "severity": row["severity"],
            "status": row["status"],
            "people": row["people"],
            "area": area or location.get("name") or "Area not provided",
            "submittedAt": row["created_at_client"],
            "receivedAt": row["received_at"],
            "assignedVolunteer": row["assigned_volunteer_name"] or None,
        }

    def request_item(row) -> dict[str, Any]:
        return {
            "reference": row["code"],
            "type": row["type"],
            "status": row["status"],
            "severity": row["severity"],
            "area": ", ".join(part for part in (row["district"], row["state"]) if part)
            or row["location_name"]
            or "Area not provided",
            "createdAt": row["created_at"],
        }

    return {
        "scope": "Your own records only",
        "sos": [sos_item(row) for row in sos_rows],
        "requests": [request_item(row) for row in request_rows],
        "notice": (
            "This is the in-app demonstration workflow. No emergency service, volunteer, SMS, "
            "email or telephone call is triggered by an SOS. Call 112 in immediate danger."
        ),
        "privacy": "Precise coordinates, phone numbers and emergency profiles are not returned.",
    }


TOOL_SCHEMAS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "get_current_weather",
            "description": "Current weather for a place, from the same service as the ATLAS dashboard. Use for temperature, humidity, wind, pressure or rainfall questions.",
            "parameters": {
                "type": "object",
                "properties": {
                    "location": {"type": "string", "description": "Place name, for example 'Kochi' or 'Mumbai'."},
                    "state": {"type": "string", "description": "Indian state or region, optional."},
                    "lat": {"type": "number", "description": "Latitude, optional if a place name is given."},
                    "lon": {"type": "number", "description": "Longitude, optional if a place name is given."},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_weather_forecast",
            "description": "Daily weather forecast for a place, up to seven days.",
            "parameters": {
                "type": "object",
                "properties": {
                    "location": {"type": "string"},
                    "state": {"type": "string"},
                    "lat": {"type": "number"},
                    "lon": {"type": "number"},
                    "days": {"type": "integer", "minimum": 1, "maximum": 7},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_location_details",
            "description": "Resolve a place name to public coordinates, district and state.",
            "parameters": {
                "type": "object",
                "properties": {"query": {"type": "string"}},
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_disaster_risk",
            "description": "ATLAS 0-100 hazard indices for flood, cyclone, thunderstorm, heatwave, landslide and wildfire. This is not a probability.",
            "parameters": {
                "type": "object",
                "properties": {
                    "location": {"type": "string"},
                    "state": {"type": "string"},
                    "lat": {"type": "number"},
                    "lon": {"type": "number"},
                    "elevation": {"type": "number"},
                    "coastal": {"type": "boolean"},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_historical_events",
            "description": "Search the curated catalogue of documented Indian disasters.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string"},
                    "hazard": {"type": "string"},
                    "state": {"type": "string"},
                    "limit": {"type": "integer", "minimum": 1, "maximum": 8},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_official_alerts",
            "description": "Return ATLAS sample bulletins. No live official IMD/NDMA feed is connected, so results are always labelled demonstration content.",
            "parameters": {
                "type": "object",
                "properties": {
                    "hazard": {"type": "string"},
                    "region": {"type": "string"},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_preparedness_guidance",
            "description": "Retrieve bundled, attributed preparedness guidance for a hazard or emergency topic.",
            "parameters": {
                "type": "object",
                "properties": {"topic": {"type": "string"}},
                "required": ["topic"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_volunteer_request_status",
            "description": "Status of the signed-in user's own SOS and assistance requests. Never another person's records.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
]


async def _execute(name: str, args: dict[str, Any], user: dict[str, Any]) -> Any:
    if name == "get_current_weather":
        return await _weather(args)
    if name == "get_weather_forecast":
        return await _forecast(args)
    if name == "get_location_details":
        return await _location(args)
    if name == "get_disaster_risk":
        return await _risk(args)
    if name == "search_historical_events":
        return _historical(args)
    if name == "get_official_alerts":
        return _alerts(args)
    if name == "get_preparedness_guidance":
        return _guidance(args)
    if name == "get_volunteer_request_status":
        return _status(args, user)
    raise ToolError(f"Unknown tool '{name}'.")


def _trim(result: Any) -> Any:
    encoded = json.dumps(result, ensure_ascii=False, default=str)
    if len(encoded) <= MAX_TOOL_RESULT_CHARS:
        return result
    return {
        "truncated": True,
        "notice": "The tool result was shortened to stay within the assistant's context budget.",
        "preview": encoded[:MAX_TOOL_RESULT_CHARS],
    }


async def execute_tool(name: str, arguments: dict[str, Any] | str | None, user: dict[str, Any]) -> dict[str, Any]:
    """Execute a tool and always return a JSON-serialisable envelope."""
    if isinstance(arguments, str):
        try:
            args = json.loads(arguments or "{}")
        except (TypeError, ValueError):
            return {"ok": False, "tool": name, "error": "Tool arguments were not valid JSON."}
    elif isinstance(arguments, dict):
        args = arguments
    else:
        args = {}
    try:
        data = await _execute(name, args, user)
        return {"ok": True, "tool": name, "data": _trim(data)}
    except ToolError as exc:
        return {"ok": False, "tool": name, "error": str(exc)}
    except Exception as exc:  # network or provider failure
        return {
            "ok": False,
            "tool": name,
            "error": f"{type(exc).__name__}: the tool could not complete. Use the dashboard or official sources.",
        }


def tool_summary(name: str, result: dict[str, Any]) -> str:
    if not result.get("ok"):
        return f"{name}: {result.get('error', 'failed')}"
    data = result.get("data") or {}
    if name in {"get_current_weather", "get_weather_forecast", "get_disaster_risk"}:
        place = (data.get("location") or {}).get("name") or "the requested place"
        mode = data.get("dataMode") or "unknown"
        return f"{name}: {place} ({mode} data)"
    if name == "search_historical_events":
        return f"{name}: {len(data.get('events') or [])} records"
    if name == "get_official_alerts":
        return f"{name}: {len(data.get('alerts') or [])} sample bulletins"
    if name == "get_preparedness_guidance":
        return f"{name}: {len(data.get('passages') or [])} passages"
    if name == "get_volunteer_request_status":
        return f"{name}: {len(data.get('sos') or [])} SOS records"
    if name == "get_location_details":
        return f"{name}: {len(data.get('results') or [])} matches"
    return name


ToolHandler = Callable[[dict[str, Any], dict[str, Any]], Awaitable[Any]]
