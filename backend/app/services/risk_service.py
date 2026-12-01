"""Transparent hazard risk index engine (rule-based, uncalibrated).

This mirrors the browser engine in ``frontend/src/lib/risk.js`` so a report or
API response has the same semantics regardless of where it was computed:

1. Output is an INDEX 0-100, never a probability.
2. Every factor exposes its raw value, score, weight, source and availability.
3. Missing inputs reduce coverage and are never imputed.
4. Earthquakes are excluded: they cannot be predicted from weather.
"""

from __future__ import annotations

from typing import Any, Callable

from ..utils import clamp, iso

SOURCE = {
    "synthetic": "Synthetic demo observation",
    "synthetic_forecast": "Synthetic demo forecast",
    "derived": "Derived from demo weather (proxy)",
    "unavailable": "Not connected in this deployment",
}

HAZARDS: list[dict[str, Any]] = [
    {
        "id": "flood",
        "label": "Flood",
        "icon": "Waves",
        "tone": "blue",
        "hex": "#2F81F7",
        "periodHours": 24,
        "inputs": [
            "Rainfall accumulations",
            "Soil moisture",
            "River gauge levels",
            "Terrain / drainage",
            "Official flood warnings",
        ],
        "limitations": [
            "No official CWC river-gauge feed is connected.",
            "Terrain is a coarse elevation proxy, not a hydrological model.",
            "Urban drainage capacity is not modelled.",
        ],
    },
    {
        "id": "cyclone",
        "label": "Cyclone",
        "icon": "Tornado",
        "tone": "violet",
        "hex": "#8B7CF6",
        "periodHours": 48,
        "inputs": [
            "Sustained wind and gusts",
            "Mean sea-level pressure",
            "Rainfall",
            "Storm track / position",
            "Sea-surface temperature",
        ],
        "limitations": [
            "No official storm-track or IMD cyclone advisory feed is connected.",
            "Sea-surface temperature and ocean heat content are unavailable.",
            "Wind radii and landfall timing are not modelled.",
        ],
    },
    {
        "id": "thunderstorm",
        "label": "Thunderstorm",
        "icon": "CloudLightning",
        "tone": "amber",
        "hex": "#F5A524",
        "periodHours": 12,
        "inputs": [
            "CAPE / instability",
            "Relative humidity",
            "Wind gusts",
            "Rainfall intensity",
            "Vertical wind shear",
        ],
        "limitations": [
            "Vertical wind shear and convective inhibition are not available.",
            "No radar or lightning detection feed is connected.",
            "Local nowcasting requires Doppler radar, which is not part of this demo.",
        ],
    },
    {
        "id": "heatwave",
        "label": "Heatwave",
        "icon": "ThermometerSun",
        "tone": "red",
        "hex": "#F04452",
        "periodHours": 72,
        "inputs": [
            "Maximum temperature",
            "Apparent temperature",
            "Humidity",
            "Duration of heat",
            "Night-time relief",
        ],
        "limitations": [
            "Official IMD heatwave criteria are district-specific and not applied here.",
            "Urban heat island effects are not modelled.",
            "Vulnerability and acclimatisation are not included.",
        ],
    },
    {
        "id": "landslide",
        "label": "Landslide",
        "icon": "Mountain",
        "tone": "amber",
        "hex": "#D98B4A",
        "periodHours": 72,
        "inputs": [
            "72-hour rainfall",
            "Rainfall intensity",
            "Soil moisture",
            "Slope / terrain",
            "Geology and land use",
        ],
        "limitations": [
            "No geological or slope-stability dataset is connected.",
            "Terrain is approximated by elevation only.",
            "Local road-cut and construction effects are not included.",
        ],
    },
    {
        "id": "wildfire",
        "label": "Wildfire",
        "icon": "Flame",
        "tone": "red",
        "hex": "#F97316",
        "periodHours": 48,
        "inputs": [
            "Temperature",
            "Relative humidity",
            "Wind speed",
            "Recent rainfall",
            "Vegetation / fuel moisture",
        ],
        "limitations": [
            "No satellite fuel-moisture or active-fire product is connected.",
            "Vegetation type and fuel load are not modelled.",
            "Lightning ignition risk is not included.",
        ],
    },
]

RISK_LEVELS = [
    {"max": 24, "label": "Low", "tone": "green", "description": "Limited weather-driven hazard signal"},
    {"max": 44, "label": "Moderate", "tone": "cyan", "description": "Some contributing factors are present"},
    {"max": 64, "label": "High", "tone": "amber", "description": "Multiple factors support elevated hazard"},
    {"max": 84, "label": "Severe", "tone": "red", "description": "Strong contributing signal in available data"},
    {"max": 100, "label": "Extreme", "tone": "violet", "description": "Very strong signal — verify with official warnings"},
]

RISK_DISCLAIMER = (
    "The ATLAS Risk Index is an uncalibrated composite index from 0-100, not a probability. "
    "It is not a return period, forecast confidence, or official warning. It has not been validated "
    "against observed disaster outcomes. Always follow IMD, NDMA, CWC and district authority guidance."
)

EARTHQUAKE_NOTE = (
    "Earthquakes are not included in this weather-driven risk index. Earthquakes cannot be predicted "
    "from temperature, rainfall, wind or pressure. Seismic hazard requires geological and seismological "
    "assessment; follow NDMA and National Center for Seismology guidance."
)


def risk_level(index: float) -> dict[str, Any]:
    for level in RISK_LEVELS:
        if index <= level["max"]:
            return level
    return RISK_LEVELS[-1]


def _round(value: float, digits: int = 0) -> float:
    factor = 10 ** digits
    return round(float(value) * factor) / factor


def _ramp(value: Any, lo: float, hi: float) -> float | None:
    if value is None:
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if lo == hi:
        return 50.0
    return clamp(((number - lo) / (hi - lo)) * 100, 0, 100)


def _factor(
    *,
    key: str,
    label: str,
    value: Any,
    unit: str,
    score: float | None,
    weight: float,
    kind: str,
    source: str,
    note: str,
    group: str = "Meteorological",
) -> dict[str, Any]:
    available = score is not None
    display = "Unavailable" if value is None else f"{value}{' ' + unit if unit else ''}"
    return {
        "key": key,
        "label": label,
        "value": value,
        "unit": unit,
        "display": display,
        "score": round(score) if available else None,
        "weight": weight,
        "kind": kind,
        "source": source,
        "note": note,
        "group": group,
        "available": available,
    }


def _sum(rows: list[dict[str, Any]], key: str) -> float:
    total = 0.0
    for row in rows:
        try:
            total += float(row.get(key) or 0)
        except (TypeError, ValueError):
            continue
    return total


def _windows(weather: dict[str, Any]) -> dict[str, float]:
    hourly = weather.get("hourly") or []
    daily = weather.get("daily") or []
    current = weather.get("current") or {}
    next_3 = daily[:3]
    max_temps = [current.get("tempC") or 0] + [d.get("maxC") or 0 for d in next_3]
    min_temps = [d.get("minC") for d in next_3 if d.get("minC") is not None] or [99]
    return {
        "rain24": _sum(hourly[:24], "rainfallMm"),
        "rain48": _sum(hourly[:48], "rainfallMm"),
        "rain72": _sum(hourly[:48], "rainfallMm") + float(daily[2].get("rainfallMm") or 0 if len(daily) > 2 else 0),
        "rain7d": sum(float(d.get("rainfallMm") or 0) for d in daily),
        "maxTemp": max(max_temps),
        "minTemp": min(min_temps),
        "hotDays": sum(1 for d in daily[:5] if (d.get("maxC") or 0) >= 37),
        "windyMax": max(
            [current.get("gustKph") or 0]
            + [d.get("windMaxKph") or 0 for d in daily[:2]]
        ),
    }


def _flood(weather: dict[str, Any], location: dict[str, Any], win: dict[str, float]) -> list[dict[str, Any]]:
    c = weather["current"]
    return [
        _factor(key="rain24", label="24-hour rainfall", value=_round(win["rain24"], 1), unit="mm", score=_ramp(win["rain24"], 0, 120), weight=0.30, kind="forecast", source=SOURCE["synthetic_forecast"], note="Accumulated from the next 24 hourly forecast steps."),
        _factor(key="rain72", label="72-hour rainfall", value=_round(win["rain72"], 1), unit="mm", score=_ramp(win["rain72"], 0, 260), weight=0.20, kind="forecast", source=SOURCE["synthetic_forecast"], note="48 hourly steps plus the third daily total."),
        _factor(key="soil", label="Soil moisture", value=_round((c.get("soilMoisture") or 0) * 100), unit="% saturation", score=_ramp(c.get("soilMoisture"), 0.15, 0.9), weight=0.22, kind="estimate", source=SOURCE["derived"], group="Hydrological", note="Derived proxy, not a gauge or satellite retrieval."),
        _factor(key="humidity", label="Relative humidity", value=c.get("humidityPct"), unit="%", score=_ramp(c.get("humidityPct"), 40, 95), weight=0.08, kind="observation", source=SOURCE["synthetic"], note="Synthetic local humidity."),
        _factor(key="terrain", label="Terrain / drainage proxy", value=location.get("elevation"), unit="m elevation", score=_ramp(location.get("elevation"), 900, 5), weight=0.10, kind="estimate", source=SOURCE["derived"], group="Terrain", note="Low elevation is used as a coarse drainage proxy. No DEM or drainage network is connected."),
        _factor(key="river", label="River gauge level", value=None, unit="", score=None, weight=0.10, kind="unavailable", source=SOURCE["unavailable"], group="Hydrological", note="Central Water Commission gauge feed not configured."),
    ]


def _cyclone(weather: dict[str, Any], location: dict[str, Any], win: dict[str, float]) -> list[dict[str, Any]]:
    c = weather["current"]
    coastal = bool(location.get("coastal"))
    return [
        _factor(key="wind", label="Sustained wind", value=c.get("windKph"), unit="km/h", score=_ramp(c.get("windKph"), 20, 160), weight=0.30, kind="observation", source=SOURCE["synthetic"], note="Synthetic 10-minute mean wind proxy."),
        _factor(key="gust", label="Wind gusts", value=c.get("gustKph"), unit="km/h", score=_ramp(c.get("gustKph"), 30, 220), weight=0.18, kind="estimate", source=SOURCE["derived"], note="Derived gust multiplier."),
        _factor(key="pressure", label="Sea-level pressure", value=c.get("pressureHpa"), unit="hPa", score=_ramp(c.get("pressureHpa"), 1012, 955), weight=0.20, kind="observation", source=SOURCE["synthetic"], note="Lower pressure increases the score."),
        _factor(key="rain24", label="24-hour rainfall", value=_round(win["rain24"], 1), unit="mm", score=_ramp(win["rain24"], 0, 220), weight=0.12, kind="forecast", source=SOURCE["synthetic_forecast"], note="Rainband proxy from synthetic forecast."),
        _factor(key="exposure", label="Coastal exposure", value="Coastal" if coastal else "Inland", unit="", score=88 if coastal else 22, weight=0.10, kind="static", source="Curated location catalogue", group="Exposure", note="Coarse coastal flag only; distance to coast is not modelled."),
        _factor(key="sst", label="Sea-surface temperature", value=None, unit="", score=None, weight=0.10, kind="unavailable", source=SOURCE["unavailable"], group="Ocean", note="No ocean/SST feed connected."),
    ]


def _thunderstorm(weather: dict[str, Any], location: dict[str, Any], win: dict[str, float]) -> list[dict[str, Any]]:
    c = weather["current"]
    return [
        _factor(key="cape", label="CAPE (instability)", value=round(c.get("capeJkg") or 0), unit="J/kg", score=_ramp(c.get("capeJkg"), 400, 4500), weight=0.32, kind="estimate", source=SOURCE["derived"], note="Derived from synthetic temperature and humidity — not a sounding."),
        _factor(key="humidity", label="Relative humidity", value=c.get("humidityPct"), unit="%", score=_ramp(c.get("humidityPct"), 45, 95), weight=0.18, kind="observation", source=SOURCE["synthetic"], note="Moisture availability proxy."),
        _factor(key="gust", label="Wind gusts", value=c.get("gustKph"), unit="km/h", score=_ramp(c.get("gustKph"), 25, 110), weight=0.18, kind="estimate", source=SOURCE["derived"], note="Downburst potential proxy."),
        _factor(key="rain", label="Rainfall intensity", value=c.get("rainfallMm"), unit="mm/h", score=_ramp(c.get("rainfallMm"), 0, 30), weight=0.12, kind="observation", source=SOURCE["synthetic"], note="Synthetic hourly intensity."),
        _factor(key="cloud", label="Cloud cover", value=c.get("cloudCoverPct"), unit="%", score=_ramp(c.get("cloudCoverPct"), 30, 100), weight=0.10, kind="observation", source=SOURCE["synthetic"], note="Convective cloud proxy."),
        _factor(key="shear", label="Vertical wind shear", value=None, unit="", score=None, weight=0.10, kind="unavailable", source=SOURCE["unavailable"], group="Atmospheric", note="No upper-air sounding or shear product connected."),
    ]


def _heatwave(weather: dict[str, Any], location: dict[str, Any], win: dict[str, float]) -> list[dict[str, Any]]:
    c = weather["current"]
    return [
        _factor(key="maxTemp", label="Maximum temperature", value=_round(win["maxTemp"], 1), unit="°C", score=_ramp(win["maxTemp"], 32, 47), weight=0.34, kind="forecast", source=SOURCE["synthetic_forecast"], note="Highest forecast maximum in the next 3 days."),
        _factor(key="feels", label="Apparent temperature", value=c.get("feelsLikeC"), unit="°C", score=_ramp(c.get("feelsLikeC"), 34, 54), weight=0.18, kind="estimate", source=SOURCE["derived"], note="Heat-index style approximation."),
        _factor(key="humidity", label="Relative humidity", value=c.get("humidityPct"), unit="%", score=_ramp(c.get("humidityPct"), 30, 92), weight=0.10, kind="observation", source=SOURCE["synthetic"], note="Humidity increases heat stress in hot conditions."),
        _factor(key="duration", label="Hot-day duration", value=win["hotDays"], unit="days ≥37°C", score=_ramp(win["hotDays"], 0, 5), weight=0.18, kind="forecast", source=SOURCE["synthetic_forecast"], note="Counts forecast days at or above 37°C."),
        _factor(key="night", label="Night-time relief", value=_round(win["minTemp"], 1), unit="°C min", score=_ramp(win["minTemp"], 24, 34), weight=0.10, kind="forecast", source=SOURCE["synthetic_forecast"], note="Warmer nights reduce recovery."),
        _factor(key="dryness", label="Surface dryness", value=_round((1 - (c.get("soilMoisture") or 0)) * 100), unit="% dry proxy", score=_ramp(1 - (c.get("soilMoisture") or 0), 0.15, 0.85), weight=0.10, kind="estimate", source=SOURCE["derived"], group="Land surface", note="Low soil moisture amplifies surface heating."),
    ]


def _landslide(weather: dict[str, Any], location: dict[str, Any], win: dict[str, float]) -> list[dict[str, Any]]:
    c = weather["current"]
    elevation = location.get("elevation") or 0
    slope_score = 92 if elevation > 1200 else 74 if elevation > 500 else 48 if elevation > 150 else 16
    return [
        _factor(key="rain72", label="72-hour rainfall", value=_round(win["rain72"], 1), unit="mm", score=_ramp(win["rain72"], 0, 320), weight=0.30, kind="forecast", source=SOURCE["synthetic_forecast"], note="Accumulated rainfall proxy."),
        _factor(key="rain24", label="24-hour rainfall", value=_round(win["rain24"], 1), unit="mm", score=_ramp(win["rain24"], 0, 160), weight=0.20, kind="forecast", source=SOURCE["synthetic_forecast"], note="Short-duration trigger proxy."),
        _factor(key="soil", label="Soil moisture", value=_round((c.get("soilMoisture") or 0) * 100), unit="% saturation", score=_ramp(c.get("soilMoisture"), 0.2, 0.95), weight=0.20, kind="estimate", source=SOURCE["derived"], group="Hydrological", note="Antecedent moisture proxy."),
        _factor(key="slope", label="Terrain / slope proxy", value=location.get("elevation"), unit="m elevation", score=slope_score, weight=0.15, kind="estimate", source=SOURCE["derived"], group="Terrain", note="Elevation is a weak proxy for slope; no DEM or slope-stability model."),
        _factor(key="geology", label="Geology / land use", value=None, unit="", score=None, weight=0.15, kind="unavailable", source=SOURCE["unavailable"], group="Terrain", note="No geological survey or land-use layer connected."),
    ]


def _wildfire(weather: dict[str, Any], location: dict[str, Any], win: dict[str, float]) -> list[dict[str, Any]]:
    c = weather["current"]
    return [
        _factor(key="temp", label="Temperature", value=c.get("tempC"), unit="°C", score=_ramp(c.get("tempC"), 24, 46), weight=0.20, kind="observation", source=SOURCE["synthetic"], note="Synthetic air temperature."),
        _factor(key="humidity", label="Relative humidity", value=c.get("humidityPct"), unit="%", score=_ramp(c.get("humidityPct"), 85, 15), weight=0.26, kind="observation", source=SOURCE["synthetic"], note="Lower humidity increases the score."),
        _factor(key="wind", label="Wind speed", value=c.get("windKph"), unit="km/h", score=_ramp(c.get("windKph"), 5, 60), weight=0.20, kind="observation", source=SOURCE["synthetic"], note="Wind-driven spread potential."),
        _factor(key="dryDays", label="7-day rainfall deficit", value=_round(win["rain7d"], 1), unit="mm", score=_ramp(win["rain7d"], 35, 0), weight=0.16, kind="forecast", source=SOURCE["synthetic_forecast"], group="Land surface", note="Lower accumulated rainfall increases the score."),
        _factor(key="dryness", label="Soil dryness proxy", value=_round((1 - (c.get("soilMoisture") or 0)) * 100), unit="% dry proxy", score=_ramp(1 - (c.get("soilMoisture") or 0), 0.15, 0.85), weight=0.12, kind="estimate", source=SOURCE["derived"], group="Land surface", note="Not equivalent to dead fuel moisture."),
        _factor(key="fuel", label="Fuel moisture / load", value=None, unit="", score=None, weight=0.06, kind="unavailable", source=SOURCE["unavailable"], group="Land surface", note="No vegetation or fuel-moisture dataset connected."),
    ]


BUILDERS: dict[str, Callable[[dict[str, Any], dict[str, Any], dict[str, float]], list[dict[str, Any]]]] = {
    "flood": _flood,
    "cyclone": _cyclone,
    "thunderstorm": _thunderstorm,
    "heatwave": _heatwave,
    "landslide": _landslide,
    "wildfire": _wildfire,
}

REASONS = {
    "rain24": lambda f: f"{f['display']} of rainfall is forecast within 24 hours",
    "rain72": lambda f: f"{f['display']} is forecast over three days",
    "soil": lambda f: f"soil moisture is estimated at {f['display']}",
    "humidity": lambda f: f"relative humidity is {f['display']}",
    "terrain": lambda f: f"the elevation proxy is {f['display']}",
    "river": lambda f: "river-gauge levels are unavailable",
    "wind": lambda f: f"sustained wind is {f['display']}",
    "gust": lambda f: f"gusts reach {f['display']}",
    "pressure": lambda f: f"sea-level pressure is {f['display']}",
    "exposure": lambda f: f"the location is classified as {str(f['display']).lower()}",
    "cape": lambda f: f"estimated CAPE is {f['display']}",
    "rain": lambda f: f"rainfall intensity is {f['display']}",
    "cloud": lambda f: f"cloud cover is {f['display']}",
    "shear": lambda f: "vertical wind shear is unavailable",
    "maxTemp": lambda f: f"the maximum temperature is {f['display']}",
    "feels": lambda f: f"apparent temperature is {f['display']}",
    "duration": lambda f: f"{f['display']} are forecast in the next five days",
    "night": lambda f: f"night-time minimum is {f['display']}",
    "dryness": lambda f: f"surface dryness proxy is {f['display']}",
    "slope": lambda f: f"terrain elevation is {f['display']}",
    "geology": lambda f: "geology and land-use data are unavailable",
    "temp": lambda f: f"temperature is {f['display']}",
    "dryDays": lambda f: f"only {f['display']} of rain is forecast over seven days",
    "fuel": lambda f: "fuel-moisture data are unavailable",
}

HEADLINES = {
    "flood": {"Low": "Limited flood signal", "Moderate": "Watch conditions for flooding", "High": "Elevated flood hazard signal", "Severe": "Strong flood hazard signal", "Extreme": "Very strong flood signal"},
    "cyclone": {"Low": "No strong cyclone signal", "Moderate": "Watch coastal wind and pressure", "High": "Elevated cyclone hazard signal", "Severe": "Strong cyclone hazard signal", "Extreme": "Very strong cyclone signal"},
    "thunderstorm": {"Low": "Low storm signal", "Moderate": "Isolated storm potential", "High": "Elevated thunderstorm signal", "Severe": "Strong thunderstorm signal", "Extreme": "Very strong storm signal"},
    "heatwave": {"Low": "Limited heat signal", "Moderate": "Watch heat accumulation", "High": "Elevated heat hazard signal", "Severe": "Strong heat hazard signal", "Extreme": "Very strong heat signal"},
    "landslide": {"Low": "Limited landslide signal", "Moderate": "Watch rainfall on slopes", "High": "Elevated landslide signal", "Severe": "Strong landslide signal", "Extreme": "Very strong landslide signal"},
    "wildfire": {"Low": "Limited fire-weather signal", "Moderate": "Watch drying conditions", "High": "Elevated fire-weather signal", "Severe": "Strong fire-weather signal", "Extreme": "Very strong fire-weather signal"},
}

FAREWELL = {
    "flood": " River levels and catchment hydrology are not connected, so flood extent and timing cannot be confirmed.",
    "cyclone": " No official storm-track or intensity advisory is connected; this is not a cyclone forecast.",
    "thunderstorm": " Radar and lightning detection are not connected; local storm cells cannot be identified.",
    "heatwave": " This is not an official heatwave declaration and does not apply IMD district criteria.",
    "landslide": " Slope stability and geology are not modelled; local terrain can differ sharply.",
    "wildfire": " Satellite hotspots and fuel moisture are not connected; this does not indicate an active fire.",
}


def _summary(hazard_id: str, level_label: str, missing_count: int, coverage: float) -> str:
    if level_label == "Low":
        lead = "Only a limited weather-driven signal is present in the available inputs."
    elif level_label == "Moderate":
        lead = "Some contributing weather factors are present, but they do not establish an emergency."
    elif level_label == "High":
        lead = "Several available factors point to elevated hazard potential."
    else:
        lead = "Multiple available factors indicate strong hazard potential in this rule-based index."
    coverage_text = f"Input coverage is {round(coverage * 100)}%. " if missing_count else ""
    return f"{lead} {coverage_text}{FAREWELL.get(hazard_id, '')}".strip()


def compute_hazard_risk(hazard_id: str, weather: dict[str, Any], location: dict[str, Any]) -> dict[str, Any]:
    hazard = next((h for h in HAZARDS if h["id"] == hazard_id), HAZARDS[0])
    win = _windows(weather)
    factors = BUILDERS[hazard["id"]](weather, location, win)

    available = [f for f in factors if f["available"]]
    coverage = sum(f["weight"] for f in available)
    available_weight = coverage or 1.0
    index = round(clamp(sum(f["score"] * f["weight"] for f in available) / available_weight, 0, 100))
    for f in factors:
        f["contribution"] = round((f["score"] * f["weight"] * 100) / available_weight) if f["available"] else 0

    level = risk_level(index)
    drivers = sorted(available, key=lambda f: f["score"] * f["weight"], reverse=True)[:3]
    missing = [f for f in factors if not f["available"]]

    reasons = [
        f"{REASONS.get(f['key'], lambda x: x['label'])(f)} — {f['score']}/100 on this input."
        for f in drivers
    ]
    if missing:
        names = ", ".join(m["label"] for m in missing)
        reasons.append(f"{names} {'are' if len(missing) > 1 else 'is'} unavailable, so input coverage is {round(coverage * 100)}%.")

    if coverage >= 0.85:
        confidence = "Moderate"
    elif coverage >= 0.70:
        confidence = "Low"
    else:
        confidence = "Very low"

    now = iso()
    return {
        "hazard": hazard["id"],
        "hazardLabel": hazard["label"],
        "index": index,
        "level": level,
        "headline": HEADLINES[hazard["id"]][level["label"]],
        "summary": _summary(hazard["id"], level["label"], len(missing), coverage),
        "isProbability": False,
        "calibrated": False,
        "operationalUse": False,
        "confidence": {
            "level": confidence,
            "score": round(coverage * 100),
            "basis": "Provisional confidence from input coverage and proxy reliance. The index has not been calibrated against observed outcomes.",
            "calibrated": False,
        },
        "coveragePct": round(coverage * 100),
        "factors": factors,
        "drivers": drivers,
        "reasons": reasons,
        "missingInputs": [{"label": m["label"], "note": m["note"], "source": m["source"]} for m in missing],
        "assessmentPeriod": {"from": now, "to": None, "hours": hazard["periodHours"]},
        "dataFreshness": (weather.get("meta") or {}).get("observedAt"),
        "dataMode": (weather.get("meta") or {}).get("dataMode", "demo"),
        "generatedAt": now,
        "methodology": "ATLAS composite hazard index v0.9 — rule-based weighted factors, renormalised over available inputs. Uncalibrated.",
        "disclaimer": RISK_DISCLAIMER,
        "inputs": hazard["inputs"],
        "limitations": hazard["limitations"] + ((weather.get("meta") or {}).get("limitations") or []),
    }


def compute_all_risks(weather: dict[str, Any], location: dict[str, Any]) -> list[dict[str, Any]]:
    return [compute_hazard_risk(h["id"], weather, location) for h in HAZARDS]


def risk_meta() -> dict[str, Any]:
    return {
        "hazards": HAZARDS,
        "levels": RISK_LEVELS,
        "disclaimer": RISK_DISCLAIMER,
        "earthquakeNote": EARTHQUAKE_NOTE,
        "isProbability": False,
        "calibrated": False,
        "engine": "atlas-risk-index/0.9",
        "methodology": "Weighted composite of available weather, terrain and exposure proxies. Missing inputs reduce coverage and are not imputed.",
    }
