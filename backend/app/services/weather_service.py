"""Weather provider adapter with an explicit synthetic fallback.

Two modes are supported:

* ``live`` (default): Open-Meteo current conditions and forecast. If the provider
  is unreachable or returns incomplete data, the synthetic bundle is returned with
  an explicit notice and ``dataMode="demo"``.
* ``demo``: a deterministic synthetic generator. Every response is marked
  ``dataMode="demo"`` and ``isSynthetic=True``.

No mode is ever silently mixed. Open-Meteo current conditions are model-based
values, not station observations, and the metadata says so. A successful live
response is cached for ``ATLAS_WEATHER_CACHE_SECONDS``; a manual refresh bypasses
the cache.
"""

from __future__ import annotations

import asyncio
import copy
import math
import random
import time
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx

from ..config import (
    LIVE_WEATHER,
    OPEN_METEO_ATTRIBUTION,
    OPEN_METEO_BASE,
    OPEN_METEO_URL,
    WEATHER_CACHE_SECONDS,
    WEATHER_TIMEOUT_SECONDS,
)
from ..utils import clamp, iso, utcnow

IST = timezone(timedelta(hours=5, minutes=30))
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

COMPASS = [
    "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
]

CURRENT_FIELDS = [
    "tempC",
    "feelsLikeC",
    "humidityPct",
    "windKph",
    "windDirDeg",
    "gustKph",
    "pressureHpa",
    "rainfallMm",
    "precipitationMm",
    "cloudCoverPct",
    "precipProbPct",
]


def compass(degrees: float) -> str:
    return COMPASS[int((degrees % 360) / 22.5 + 0.5) % 16]


def _round(value: float, digits: int = 1) -> float:
    return round(float(value), digits)


def _round_or_none(value: Any, digits: int = 1) -> float | None:
    if value is None or value == "":
        return None
    try:
        return round(float(value), digits)
    except (TypeError, ValueError):
        return None


def _int_or_none(value: Any) -> int | None:
    if value is None or value == "":
        return None
    try:
        return int(round(float(value)))
    except (TypeError, ValueError):
        return None


def _monsoon_factor(day_of_year: int, lat: float) -> float:
    # Broad monsoon envelope centred on late July; stronger at lower latitudes.
    base = math.exp(-((day_of_year - 205) / 52) ** 2)
    return clamp(base * (1.1 - abs(lat - 15) / 55), 0.0, 1.0)


def _climate(lat: float, lon: float) -> dict[str, float]:
    """Coarse climatological priors used only by the synthetic generator."""
    return {
        "mean_c": 27.8 - abs(lat - 18) * 0.28,
        "amp_c": 3.6 + abs(lat - 18) * 0.16,
        "humidity": clamp(62 + (80 - abs(lon - 78)) * 0.55, 38, 88),
        "wind": 9 + abs(lat - 15) * 0.45,
        "rain_base": 1.6 + _monsoon_factor(205, lat) * 3.2,
    }


def _condition(cape: float, rain: float, humidity: float, visibility: float, cloud: float) -> str:
    if cape > 2200 and rain > 3.5:
        return "Thunderstorm"
    if rain >= 7.5:
        return "Heavy rain"
    if rain >= 2.5:
        return "Rain"
    if rain >= 0.2:
        return "Light rain"
    if humidity > 90 and visibility < 3:
        return "Fog"
    if cloud > 78:
        return "Overcast"
    if cloud > 42:
        return "Partly cloudy"
    if cloud > 20:
        return "Mostly clear"
    return "Clear"


def generate_synthetic_weather(
    *,
    lat: float,
    lon: float,
    name: str,
    state: str,
    location_id: str,
    at: datetime | None = None,
    notice: str | None = None,
    fallback_reason: str | None = None,
) -> dict[str, Any]:
    now = (at or utcnow()).astimezone(timezone.utc)
    local = now.astimezone(IST)
    day_of_year = int(local.strftime("%j"))
    seed = f"{round(lat, 2)}:{round(lon, 2)}:{local.strftime('%Y%m%d%H')}:{location_id}"
    rng = random.Random(seed)
    climate = _climate(lat, lon)

    seasonal = math.cos(2 * math.pi * (day_of_year - 135) / 365)
    monsoon = _monsoon_factor(day_of_year, lat)
    hour = local.hour + local.minute / 60
    diurnal = math.cos(2 * math.pi * (hour - 15) / 24)

    temp = _round(climate["mean_c"] + climate["amp_c"] * seasonal + 6.4 * diurnal + rng.uniform(-0.8, 0.8), 1)
    temp = clamp(temp, 2, 49)
    humidity = _round(clamp(climate["humidity"] + monsoon * 16 - diurnal * 7 + rng.uniform(-4, 4), 18, 99), 0)
    cloud = _round(clamp(24 + monsoon * 46 + rng.uniform(-12, 20), 1, 100), 0)
    rain_chance = clamp(0.05 + monsoon * 0.42 + (cloud / 100) * 0.12, 0, 0.9)
    rainfall = _round(max(0.0, rng.expovariate(0.9) - 0.4), 1) if rng.random() < rain_chance else 0.0
    wind = _round(clamp(climate["wind"] + rng.uniform(-4, 8) + monsoon * 4, 2, 85), 0)
    gust = _round(clamp(wind * 1.45 + rng.uniform(2, 8), wind + 2, 120), 0)
    wind_dir = _round((205 + rng.uniform(-55, 55)) % 360, 0)
    pressure = _round(clamp(1014.5 - monsoon * 4.5 - rainfall * 0.25 + rng.uniform(-1.5, 1.5), 985, 1032), 1)
    soil = _round(clamp(0.13 + monsoon * 0.32 + humidity / 420 + rng.uniform(-0.03, 0.03), 0.05, 0.95), 2)
    cape = _round(clamp((temp - 18) * 92 * (humidity / 100) * (1.2 - monsoon * 0.35) + rng.uniform(-180, 260), 0, 5200), 0)
    visibility = _round(clamp(10 - rainfall * 0.55 - (humidity - 88 if humidity > 88 else 0) * 0.2 + rng.uniform(-0.4, 0.4), 0.8, 12), 1)
    dew = _round(temp - (100 - humidity) / 5, 1)
    uv = _round(clamp(10.5 - cloud / 14 - abs(seasonal) * 1.8, 0, 12), 1)

    if temp >= 27:
        feels = _round(temp + (humidity - 45) * 0.055 + max(0, temp - 32) * 0.18, 1)
    elif temp <= 10:
        feels = _round(temp - max(0, wind - 10) * 0.09, 1)
    else:
        feels = _round(temp + (humidity - 55) * 0.012, 1)

    condition = _condition(cape, rainfall, humidity, visibility, cloud)
    precip_prob = int(clamp(rainfall * 12 + monsoon * 32 + cloud * 0.3, 0, 96))

    current = {
        "tempC": temp,
        "feelsLikeC": feels,
        "condition": condition,
        "weatherCode": None,
        "isDay": None,
        "windKph": wind,
        "windDirDeg": wind_dir,
        "windDirCompass": compass(wind_dir),
        "gustKph": gust,
        "humidityPct": humidity,
        "pressureHpa": pressure,
        "surfacePressureHpa": None,
        "rainfallMm": rainfall,
        "precipitationMm": rainfall,
        "rainMm": rainfall,
        "precipProbPct": precip_prob,
        "cloudCoverPct": cloud,
        "visibilityKm": visibility,
        "soilMoisture": soil,
        "capeJkg": cape,
        "dewPointC": dew,
        "uvIndex": uv,
        "kind": "synthetic-observation",
    }

    hourly = []
    for i in range(48):
        t = now + timedelta(hours=i)
        local_t = t.astimezone(IST)
        h = local_t.hour + local_t.minute / 60
        diurnal_off = 6.4 * math.cos(2 * math.pi * (h - 15) / 24) - 6.4 * diurnal
        noise = rng.uniform(-1, 1)
        h_temp = _round(clamp(temp + diurnal_off + noise * 1.1, 0, 51), 1)
        rain_factor = clamp(0.35 + 0.9 * max(0, math.sin((i + hour) / 5.3 + rng.random() * 3)), 0, 1.8)
        h_rain = _round(max(0, rainfall * rain_factor * (0.45 + 0.55 * monsoon)), 1)
        h_humidity = int(clamp(humidity - diurnal_off * 2.1 + noise * 4, 20, 99))
        h_cloud = int(clamp(cloud + noise * 14 + h_rain * 4, 1, 100))
        h_cape = int(clamp(cape + noise * 260 + h_rain * 30, 0, 5200))
        hourly.append(
            {
                "time": iso(t),
                "tempC": h_temp,
                "feelsLikeC": _round(h_temp + (h_humidity - 60) * 0.04 if h_humidity > 70 else h_temp, 1),
                "precipProbPct": int(clamp(h_rain * 13 + monsoon * 25 + h_cloud * 0.22 + noise * 8, 0, 97)),
                "rainfallMm": h_rain,
                "precipitationMm": h_rain,
                "rainMm": h_rain,
                "windKph": int(clamp(wind + noise * 7, 2, 90)),
                "windDirDeg": int((wind_dir + noise * 24 + 360) % 360),
                "windDirCompass": compass(int((wind_dir + noise * 24 + 360) % 360)),
                "gustKph": int(clamp(wind * 1.4 + noise * 6 + 3, 2, 120)),
                "humidityPct": h_humidity,
                "pressureHpa": _round(pressure + math.sin(i / 6) * 0.8, 1),
                "cloudCoverPct": h_cloud,
                "capeJkg": h_cape,
                "weatherCode": None,
                "condition": _condition(h_cape, h_rain, h_humidity, 10, h_cloud),
                "kind": "synthetic-observation" if i < 2 else "synthetic-forecast",
            }
        )

    daily = []
    for d in range(7):
        day_start = now + timedelta(days=d)
        dp = day_start.astimezone(IST)
        factor = 0.72 + 0.55 * abs(math.sin((int(dp.strftime("%j")) + d) / 4.7))
        rain = _round(max(0, rainfall * factor * (0.7 + 0.6 * monsoon) + (0 if d == 0 else max(0, rng.uniform(-0.5, 2.2)))), 1)
        max_c = _round(clamp(temp + 2.6 + math.sin((int(dp.strftime("%j")) + d) / 3) * 1.7, 2, 51), 1)
        min_c = clamp(_round(max_c - (5.5 + (1 - climate["humidity"] / 100) * 4.5), 1), -5, 40)
        daily.append(
            {
                "date": day_start.date().isoformat(),
                "minC": min_c,
                "maxC": max_c,
                "rainfallMm": rain,
                "precipitationMm": rain,
                "rainMm": rain,
                "precipProbPct": int(clamp(rain * 11 + monsoon * 30 + 8, 0, 96)),
                "windMaxKph": int(clamp(wind + 6 + rng.uniform(-2, 7), 4, 95)),
                "humidityPct": int(clamp(humidity + rng.uniform(-5, 5), 20, 99)),
                "weatherCode": None,
                "condition": "Heavy rain" if rain > 8 else "Rain" if rain > 2.5 else "Light rain" if rain > 0.3 else "Partly cloudy" if cloud > 60 else "Mostly clear",
                "sunrise": "06:10",
                "sunset": "18:05",
                "kind": "synthetic-forecast",
            }
        )

    climatology = []
    for month in range(12):
        mid_doy = 15 + month * 30.4
        s = math.cos(2 * math.pi * (mid_doy - 135) / 365)
        climatology.append(
            {
                "month": MONTHS[month],
                "tempC": _round(climate["mean_c"] + climate["amp_c"] * 0.44 * s, 1),
                "rainfallMm": _round(
                    climate["rain_base"] * 30 * max(0.05, math.exp(-((mid_doy - 205) / 46) ** 2) * 0.9 + 0.15),
                    0,
                ),
                "humidityPct": int(clamp(climate["humidity"] - 8 * s + 10 * math.exp(-((mid_doy - 205) / 46) ** 2), 20, 99)),
                "kind": "synthetic-climatology",
            }
        )

    limitations = [
        "Synthetic values generated by the ATLAS demonstration backend.",
        "Not an observation, forecast, reanalysis or official warning.",
        "Do not use for safety, operational or emergency decisions.",
        "River-gauge, soil-hydrology, exposure and official warning feeds are not connected.",
    ]

    return {
        "location": {
            "id": location_id,
            "name": name,
            "state": state,
            "district": "",
            "lat": lat,
            "lon": lon,
            "elevation": None,
        },
        "current": current,
        "hourly": hourly,
        "daily": daily,
        "climatology": climatology,
        "meta": {
            "dataMode": "demo",
            "isSynthetic": True,
            "provider": "synthetic",
            "generatedAt": iso(now),
            "fetchedAt": iso(now),
            "servedAt": iso(now),
            "observedAt": iso(now),
            "observationType": "Synthetic demonstration observation",
            "forecastType": "Synthetic demonstration forecast",
            "forecastHorizonHours": 48,
            "forecastHorizonDays": 7,
            "timezone": "Asia/Kolkata",
            "climatologySynthetic": True,
            "source": {
                "name": "ATLAS backend synthetic generator",
                "kind": "synthetic",
                "licence": "Sample data — no real-world validity",
                "url": None,
            },
            "attribution": None,
            "attributionUrl": None,
            "cache": None,
            "isFallback": bool(fallback_reason),
            "fallbackReason": fallback_reason,
            "liveRequested": bool(LIVE_WEATHER),
            "completenessPct": 100,
            "availableVariables": list(CURRENT_FIELDS),
            "missingVariables": [],
            "limitations": limitations,
            "notice": notice
            or "Demonstration mode: these values are synthetic and are not real observations or forecasts.",
        },
    }


WMO_CONDITIONS = {
    0: "Clear",
    1: "Mostly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Fog",
    51: "Light drizzle",
    53: "Drizzle",
    55: "Drizzle",
    56: "Freezing drizzle",
    57: "Freezing drizzle",
    61: "Light rain",
    63: "Rain",
    65: "Heavy rain",
    66: "Freezing rain",
    67: "Freezing rain",
    71: "Light snow",
    73: "Snow",
    75: "Heavy snow",
    77: "Snow grains",
    80: "Light rain",
    81: "Rain",
    82: "Heavy rain",
    85: "Light snow",
    86: "Heavy snow",
    95: "Thunderstorm",
    96: "Thunderstorm",
    99: "Thunderstorm",
}


def _wmo_condition(code: Any) -> str:
    try:
        return WMO_CONDITIONS.get(int(code), "Mixed conditions")
    except (TypeError, ValueError):
        return "Unknown"


def _ist_time(value: str | None) -> str | None:
    """Return an ISO timestamp for an Open-Meteo local (IST) value."""
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return value
    if parsed.tzinfo is None:
        local = parsed.replace(tzinfo=IST)
    else:
        local = parsed.astimezone(IST)
    return iso(local)


def _provider_iso(value: str | None) -> str | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=IST)
    return iso(parsed)


def _params(*, lat: float, lon: float) -> dict[str, Any]:
    return {
        "latitude": lat,
        "longitude": lon,
        "timezone": "Asia/Kolkata",
        "forecast_days": 7,
        "current": ",".join(
            [
                "temperature_2m",
                "relative_humidity_2m",
                "apparent_temperature",
                "precipitation",
                "rain",
                "weather_code",
                "is_day",
                "cloud_cover",
                "pressure_msl",
                "surface_pressure",
                "wind_speed_10m",
                "wind_direction_10m",
                "wind_gusts_10m",
            ]
        ),
        "hourly": ",".join(
            [
                "temperature_2m",
                "relative_humidity_2m",
                "apparent_temperature",
                "precipitation",
                "rain",
                "precipitation_probability",
                "weather_code",
                "cloud_cover",
                "pressure_msl",
                "wind_speed_10m",
                "wind_direction_10m",
                "wind_gusts_10m",
                "soil_moisture_0_to_10cm",
                "cape",
                "visibility",
            ]
        ),
        "daily": ",".join(
            [
                "weather_code",
                "temperature_2m_max",
                "temperature_2m_min",
                "precipitation_sum",
                "rain_sum",
                "precipitation_probability_max",
                "wind_speed_10m_max",
                "sunrise",
                "sunset",
            ]
        ),
        "wind_speed_unit": "kmh",
    }


def _map_open_meteo(
    data: dict[str, Any],
    *,
    lat: float,
    lon: float,
    name: str,
    state: str,
    location_id: str,
    fetched_at: str | None = None,
) -> dict[str, Any]:
    """Map an Open-Meteo response to the shape consumed by the ATLAS UI."""
    fetched_at = fetched_at or iso()
    current_raw = data.get("current") or {}
    if current_raw.get("temperature_2m") is None:
        raise ValueError("Provider response did not include current temperature.")

    hourly_raw = data.get("hourly") or {}
    times = hourly_raw.get("time") or []
    if not times:
        raise ValueError("Provider response did not include hourly data.")

    now_local = utcnow().astimezone(IST).replace(tzinfo=None)
    start = 0
    for i, value in enumerate(times):
        try:
            candidate = datetime.fromisoformat(value)
        except ValueError:
            continue
        if candidate >= now_local.replace(minute=0, second=0, microsecond=0):
            start = i
            break

    def hval(key: str, index: int, fallback: Any = None) -> Any:
        values = hourly_raw.get(key) or []
        if 0 <= index < len(values) and values[index] is not None:
            return values[index]
        return fallback

    temp = _round_or_none(current_raw.get("temperature_2m"), 1)
    feels = _round_or_none(current_raw.get("apparent_temperature"), 1)
    humidity = _int_or_none(current_raw.get("relative_humidity_2m"))
    pressure = _round_or_none(current_raw.get("pressure_msl"), 1)
    surface_pressure = _round_or_none(current_raw.get("surface_pressure"), 1)
    precip = _round_or_none(current_raw.get("precipitation"), 1)
    rain = _round_or_none(current_raw.get("rain"), 1)
    rainfall = rain if rain is not None else precip
    cloud = _int_or_none(current_raw.get("cloud_cover"))
    wind = _round_or_none(current_raw.get("wind_speed_10m"), 0)
    gust = _round_or_none(current_raw.get("wind_gusts_10m"), 0)
    wind_dir = _round_or_none(current_raw.get("wind_direction_10m"), 0)
    weather_code = _int_or_none(current_raw.get("weather_code"))
    is_day = current_raw.get("is_day")
    if is_day is not None:
        is_day = bool(is_day)

    visibility_raw = hval("visibility", start)
    visibility = _round_or_none(visibility_raw, 1)
    if visibility is not None:
        visibility = _round(visibility / 1000, 1)
    soil = _round_or_none(hval("soil_moisture_0_to_10cm", start), 2)
    cape = _round_or_none(hval("cape", start), 0)
    precip_prob = _int_or_none(hval("precipitation_probability", start))

    dew = None
    if temp is not None and humidity is not None:
        dew = _round(temp - (100 - humidity) / 5, 1)

    current = {
        "tempC": temp,
        "feelsLikeC": feels,
        "condition": _wmo_condition(weather_code),
        "weatherCode": weather_code,
        "isDay": is_day,
        "windKph": wind,
        "windDirDeg": wind_dir,
        "windDirCompass": compass(float(wind_dir)) if wind_dir is not None else None,
        "gustKph": gust,
        "humidityPct": humidity,
        "pressureHpa": pressure,
        "surfacePressureHpa": surface_pressure,
        "rainfallMm": rainfall,
        "precipitationMm": precip,
        "rainMm": rain,
        "precipProbPct": precip_prob,
        "cloudCoverPct": cloud,
        "visibilityKm": visibility,
        "soilMoisture": soil,
        "capeJkg": cape,
        "dewPointC": dew,
        "uvIndex": None,
        "kind": "model-current",
    }

    hourly = []
    for offset in range(48):
        i = start + offset
        if i >= len(times):
            break
        h_temp = _round_or_none(hval("temperature_2m", i), 1)
        h_humidity = _int_or_none(hval("relative_humidity_2m", i))
        h_precip = _round_or_none(hval("precipitation", i), 1)
        h_rain = _round_or_none(hval("rain", i), 1)
        h_rainfall = h_rain if h_rain is not None else h_precip
        h_wind = _round_or_none(hval("wind_speed_10m", i), 0)
        h_gust = _round_or_none(hval("wind_gusts_10m", i), 0)
        h_wind_dir = _round_or_none(hval("wind_direction_10m", i), 0)
        h_code = _int_or_none(hval("weather_code", i))
        hourly.append(
            {
                "time": _ist_time(times[i]),
                "tempC": h_temp,
                "feelsLikeC": _round_or_none(hval("apparent_temperature", i), 1),
                "precipProbPct": _int_or_none(hval("precipitation_probability", i)),
                "rainfallMm": h_rainfall,
                "precipitationMm": h_precip,
                "rainMm": h_rain,
                "windKph": h_wind,
                "windDirDeg": h_wind_dir,
                "windDirCompass": compass(float(h_wind_dir)) if h_wind_dir is not None else None,
                "gustKph": h_gust,
                "humidityPct": h_humidity,
                "pressureHpa": _round_or_none(hval("pressure_msl", i), 1),
                "cloudCoverPct": _int_or_none(hval("cloud_cover", i)),
                "capeJkg": _round_or_none(hval("cape", i), 0),
                "weatherCode": h_code,
                "condition": _wmo_condition(h_code),
                "kind": "forecast",
            }
        )

    daily_raw = data.get("daily") or {}
    daily = []
    dates = daily_raw.get("time") or []
    for i, date_value in enumerate(dates[:7]):
        def dval(key: str, fallback: Any = None) -> Any:
            values = daily_raw.get(key) or []
            return values[i] if i < len(values) and values[i] is not None else fallback

        d_rain = _round_or_none(dval("rain_sum"), 1)
        d_precip = _round_or_none(dval("precipitation_sum"), 1)
        d_code = _int_or_none(dval("weather_code"))
        daily.append(
            {
                "date": date_value,
                "minC": _round_or_none(dval("temperature_2m_min"), 1),
                "maxC": _round_or_none(dval("temperature_2m_max"), 1),
                "rainfallMm": d_rain if d_rain is not None else d_precip,
                "precipitationMm": d_precip,
                "rainMm": d_rain,
                "precipProbPct": _int_or_none(dval("precipitation_probability_max")),
                "windMaxKph": _round_or_none(dval("wind_speed_10m_max"), 0),
                "humidityPct": None,
                "weatherCode": d_code,
                "condition": _wmo_condition(d_code),
                "sunrise": (dval("sunrise", "") or "")[-5:],
                "sunset": (dval("sunset", "") or "")[-5:],
                "kind": "forecast",
            }
        )

    climatology = generate_synthetic_weather(
        lat=lat, lon=lon, name=name, state=state, location_id=location_id
    )["climatology"]

    present = [key for key in CURRENT_FIELDS if current.get(key) is not None]
    missing = [key for key in CURRENT_FIELDS if current.get(key) is None]
    completeness = round(100 * len(present) / len(CURRENT_FIELDS)) if CURRENT_FIELDS else 0
    provider_time = _provider_iso(current_raw.get("time"))
    horizon_hours = len(hourly)
    horizon_days = len(daily)

    return {
        "location": {
            "id": location_id,
            "name": name,
            "state": state,
            "district": "",
            "lat": lat,
            "lon": lon,
            "elevation": data.get("elevation"),
        },
        "current": current,
        "hourly": hourly,
        "daily": daily,
        "climatology": climatology,
        "meta": {
            "dataMode": "live",
            "isSynthetic": False,
            "provider": "open-meteo",
            "generatedAt": fetched_at,
            "fetchedAt": fetched_at,
            "servedAt": iso(),
            "observedAt": provider_time or fetched_at,
            "providerTime": provider_time,
            "observationType": "Open-Meteo model current conditions (not a station observation)",
            "forecastType": "Open-Meteo model forecast (not an official warning)",
            "forecastHorizonHours": horizon_hours,
            "forecastHorizonDays": horizon_days,
            "timezone": "Asia/Kolkata",
            "source": {
                "name": "Open-Meteo",
                "kind": "provider",
                "licence": "CC BY 4.0 (Open-Meteo)",
                "url": OPEN_METEO_URL,
            },
            "attribution": OPEN_METEO_ATTRIBUTION,
            "attributionUrl": OPEN_METEO_URL,
            "cache": {"hit": False, "ttlSeconds": WEATHER_CACHE_SECONDS},
            "isFallback": False,
            "fallbackReason": None,
            "liveRequested": True,
            "climatologySynthetic": True,
            "completenessPct": completeness,
            "availableVariables": present,
            "missingVariables": missing,
            "limitations": [
                "Open-Meteo current conditions are model-based and may differ from a nearby weather station.",
                "Weather model output is not an official IMD/NDMA warning.",
                "Monthly climatology is a synthetic comparison, not a provider product.",
                "River-gauge, official flood warnings, exposure and vulnerability data are not connected.",
            ],
            "notice": (
                "Live weather data from Open-Meteo. Current conditions are model-based, "
                "not station observations. Risk indices remain uncalibrated and are not official warnings."
            ),
        },
    }


async def fetch_open_meteo(
    *, lat: float, lon: float, name: str, state: str, location_id: str
) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=WEATHER_TIMEOUT_SECONDS) as client:
        response = await client.get(f"{OPEN_METEO_BASE}/forecast", params=_params(lat=lat, lon=lon))
        response.raise_for_status()
        data = response.json()
    return _map_open_meteo(
        data,
        lat=lat,
        lon=lon,
        name=name,
        state=state,
        location_id=location_id,
        fetched_at=iso(),
    )


# Successful live responses are cached by rounded coordinates. Manual refresh
# bypasses the cache so the UI can always request a genuinely fresh provider read.
_CACHE: dict[tuple[float, float], dict[str, Any]] = {}
_CACHE_LOCK = asyncio.Lock()


def _cache_key(lat: float, lon: float) -> tuple[float, float]:
    return (round(float(lat), 3), round(float(lon), 3))


def _cache_lookup(key: tuple[float, float]) -> dict[str, Any] | None:
    entry = _CACHE.get(key)
    if not entry:
        return None
    if entry["expiresAt"] <= time.monotonic():
        _CACHE.pop(key, None)
        return None
    return entry


def clear_weather_cache() -> None:
    _CACHE.clear()


def _cached_payload(
    entry: dict[str, Any],
    *,
    lat: float,
    lon: float,
    name: str,
    state: str,
    location_id: str,
) -> dict[str, Any]:
    payload = copy.deepcopy(entry["payload"])
    payload["location"].update(
        {
            "id": location_id,
            "name": name,
            "state": state,
            "lat": lat,
            "lon": lon,
        }
    )
    age = max(0, round(time.monotonic() - entry["storedAt"]))
    meta = payload["meta"]
    meta["servedAt"] = iso()
    meta["cache"] = {
        "hit": True,
        "ttlSeconds": WEATHER_CACHE_SECONDS,
        "ageSeconds": age,
        "fetchedAt": meta.get("fetchedAt"),
    }
    return payload


async def get_weather(
    *, lat: float, lon: float, name: str, state: str, location_id: str, refresh: bool = False
) -> dict[str, Any]:
    if LIVE_WEATHER:
        key = _cache_key(lat, lon)
        if not refresh:
            entry = _cache_lookup(key)
            if entry:
                return _cached_payload(
                    entry, lat=lat, lon=lon, name=name, state=state, location_id=location_id
                )
        try:
            payload = await fetch_open_meteo(
                lat=lat, lon=lon, name=name, state=state, location_id=location_id
            )
            async with _CACHE_LOCK:
                _CACHE[key] = {
                    "storedAt": time.monotonic(),
                    "expiresAt": time.monotonic() + WEATHER_CACHE_SECONDS,
                    "payload": copy.deepcopy(payload),
                }
            return payload
        except Exception as exc:  # network, provider or parsing failure
            reason = f"Open-Meteo request failed ({type(exc).__name__})."
            return generate_synthetic_weather(
                lat=lat,
                lon=lon,
                name=name,
                state=state,
                location_id=location_id,
                notice=(
                    "Live weather provider was enabled but could not be reached "
                    f"({type(exc).__name__}). Showing synthetic demonstration data instead."
                ),
                fallback_reason=reason,
            )
    return generate_synthetic_weather(
        lat=lat,
        lon=lon,
        name=name,
        state=state,
        location_id=location_id,
        notice=(
            "Live weather is disabled in this deployment (ATLAS_LIVE_WEATHER=0). "
            "Showing synthetic demonstration data instead."
        ),
        fallback_reason="Live weather disabled by configuration.",
    )
