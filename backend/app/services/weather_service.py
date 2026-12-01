"""Weather provider adapter with an explicit synthetic fallback.

Two modes are supported:

* ``demo`` (default): a deterministic synthetic generator. Every response is
  marked ``dataMode="demo"`` and ``isSynthetic=True``.
* ``live``: optional Open-Meteo request, enabled with ``ATLAS_LIVE_WEATHER=1``.
  If the request fails, the synthetic bundle is returned with a notice.

No mode is ever silently mixed: the metadata states which provider produced the
values and which values are estimates.
"""

from __future__ import annotations

import math
import random
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx

from ..config import LIVE_WEATHER, OPEN_METEO_BASE, WEATHER_TIMEOUT_SECONDS
from ..utils import clamp, iso, utcnow

IST = timezone(timedelta(hours=5, minutes=30))
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

COMPASS = [
    "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
]


def compass(degrees: float) -> str:
    return COMPASS[int((degrees % 360) / 22.5 + 0.5) % 16]


def _round(value: float, digits: int = 1) -> float:
    return round(float(value), digits)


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
        "windKph": wind,
        "windDirDeg": wind_dir,
        "windDirCompass": compass(wind_dir),
        "gustKph": gust,
        "humidityPct": humidity,
        "pressureHpa": pressure,
        "rainfallMm": rainfall,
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
                "windKph": int(clamp(wind + noise * 7, 2, 90)),
                "windDirDeg": int((wind_dir + noise * 24 + 360) % 360),
                "humidityPct": h_humidity,
                "pressureHpa": _round(pressure + math.sin(i / 6) * 0.8, 1),
                "cloudCoverPct": h_cloud,
                "capeJkg": h_cape,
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
                "precipProbPct": int(clamp(rain * 11 + monsoon * 30 + 8, 0, 96)),
                "windMaxKph": int(clamp(wind + 6 + rng.uniform(-2, 7), 4, 95)),
                "humidityPct": int(clamp(humidity + rng.uniform(-5, 5), 20, 99)),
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
            "generatedAt": iso(now),
            "observedAt": iso(now),
            "observationType": "Synthetic demonstration observation",
            "forecastHorizonHours": 48,
            "forecastHorizonDays": 7,
            "source": {
                "name": "ATLAS backend synthetic generator",
                "kind": "synthetic",
                "licence": "Sample data — no real-world validity",
                "url": None,
            },
            "completenessPct": 96,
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
    61: "Light rain",
    63: "Rain",
    65: "Heavy rain",
    66: "Freezing rain",
    67: "Freezing rain",
    71: "Light snow",
    73: "Snow",
    75: "Heavy snow",
    80: "Light rain",
    81: "Rain",
    82: "Heavy rain",
    95: "Thunderstorm",
    96: "Thunderstorm",
    99: "Thunderstorm",
}


def _wmo_condition(code: Any) -> str:
    try:
        return WMO_CONDITIONS.get(int(code), "Mixed conditions")
    except (TypeError, ValueError):
        return "Unknown"


def _ist_time(value: str) -> str:
    # Open-Meteo returns a local (Asia/Kolkata) naive timestamp when timezone is set.
    return f"{value}:00+05:30"


async def fetch_open_meteo(
    *, lat: float, lon: float, name: str, state: str, location_id: str
) -> dict[str, Any]:
    params = {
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
                "weather_code",
                "cloud_cover",
                "pressure_msl",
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
                "precipitation_probability_max",
                "wind_speed_10m_max",
                "sunrise",
                "sunset",
            ]
        ),
        "wind_speed_unit": "kmh",
    }
    async with httpx.AsyncClient(timeout=WEATHER_TIMEOUT_SECONDS) as client:
        response = await client.get(f"{OPEN_METEO_BASE}/forecast", params=params)
        response.raise_for_status()
        data = response.json()

    current_raw = data.get("current") or {}
    if "temperature_2m" not in current_raw:
        raise ValueError("Provider response did not include current temperature.")

    hourly_raw = data.get("hourly") or {}
    times = hourly_raw.get("time") or []
    if not times:
        raise ValueError("Provider response did not include hourly data.")

    now_local = utcnow().astimezone(IST)
    start = 0
    for i, value in enumerate(times):
        try:
            candidate = datetime.fromisoformat(value)
        except ValueError:
            continue
        if candidate >= now_local.replace(tzinfo=None, minute=0, second=0, microsecond=0):
            start = i
            break

    def hval(key: str, index: int, fallback: Any = None) -> Any:
        values = hourly_raw.get(key) or []
        if index < len(values) and values[index] is not None:
            return values[index]
        return fallback

    current = {
        "tempC": _round(current_raw.get("temperature_2m", 0), 1),
        "feelsLikeC": _round(current_raw.get("apparent_temperature", current_raw.get("temperature_2m", 0)), 1),
        "condition": _wmo_condition(current_raw.get("weather_code")),
        "windKph": _round(current_raw.get("wind_speed_10m", 0), 0),
        "windDirDeg": _round(current_raw.get("wind_direction_10m", 0), 0),
        "windDirCompass": compass(float(current_raw.get("wind_direction_10m", 0) or 0)),
        "gustKph": _round(current_raw.get("wind_gusts_10m", 0), 0),
        "humidityPct": int(round(current_raw.get("relative_humidity_2m", 0) or 0)),
        "pressureHpa": _round(current_raw.get("pressure_msl", 0), 1),
        "rainfallMm": _round(current_raw.get("precipitation", 0), 1),
        "precipProbPct": int(hval("precipitation_probability", start, 0) or 0),
        "cloudCoverPct": int(round(current_raw.get("cloud_cover", 0) or 0)),
        "visibilityKm": _round((hval("visibility", start, 10000) or 10000) / 1000, 1),
        "soilMoisture": _round(hval("soil_moisture_0_to_10cm", start, 0.2) or 0.2, 2),
        "capeJkg": _round(hval("cape", start, 0) or 0, 0),
        "dewPointC": _round(
            current_raw.get("temperature_2m", 0)
            - (100 - (current_raw.get("relative_humidity_2m", 60) or 60)) / 5,
            1,
        ),
        "uvIndex": None,
        "kind": "observation",
    }

    hourly = []
    for offset in range(48):
        i = start + offset
        if i >= len(times):
            break
        humidity = hval("relative_humidity_2m", i, 60) or 60
        temp = hval("temperature_2m", i, 0) or 0
        wind_dir = float(hval("wind_direction_10m", i, 0) or 0)
        hourly.append(
            {
                "time": _ist_time(times[i]),
                "tempC": _round(temp, 1),
                "feelsLikeC": _round(hval("apparent_temperature", i, temp) or temp, 1),
                "precipProbPct": int(hval("precipitation_probability", i, 0) or 0),
                "rainfallMm": _round(hval("precipitation", i, 0) or 0, 1),
                "windKph": _round(hval("wind_speed_10m", i, 0) or 0, 0),
                "windDirDeg": int(wind_dir),
                "windDirCompass": compass(wind_dir),
                "humidityPct": int(humidity),
                "pressureHpa": _round(hval("pressure_msl", i, 1013) or 1013, 1),
                "cloudCoverPct": int(hval("cloud_cover", i, 0) or 0),
                "capeJkg": _round(hval("cape", i, 0) or 0, 0),
                "kind": "observation" if offset < 2 else "forecast",
            }
        )

    daily_raw = data.get("daily") or {}
    daily = []
    dates = daily_raw.get("time") or []
    for i, date_value in enumerate(dates[:7]):
        def dval(key: str, fallback: Any = None) -> Any:
            values = daily_raw.get(key) or []
            return values[i] if i < len(values) and values[i] is not None else fallback

        daily.append(
            {
                "date": date_value,
                "minC": _round(dval("temperature_2m_min", 0), 1),
                "maxC": _round(dval("temperature_2m_max", 0), 1),
                "rainfallMm": _round(dval("precipitation_sum", 0), 1),
                "precipProbPct": int(dval("precipitation_probability_max", 0) or 0),
                "windMaxKph": _round(dval("wind_speed_10m_max", 0), 0),
                "humidityPct": current["humidityPct"],
                "condition": _wmo_condition(dval("weather_code")),
                "sunrise": (dval("sunrise", "") or "")[-5:],
                "sunset": (dval("sunset", "") or "")[-5:],
                "kind": "forecast",
            }
        )

    climatology = generate_synthetic_weather(
        lat=lat, lon=lon, name=name, state=state, location_id=location_id
    )["climatology"]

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
            "generatedAt": iso(),
            "observedAt": iso(),
            "observationType": "Provider current conditions and forecast",
            "forecastHorizonHours": 48,
            "forecastHorizonDays": 7,
            "source": {
                "name": "Open-Meteo",
                "kind": "provider",
                "licence": "CC BY 4.0 (Open-Meteo)",
                "url": "https://open-meteo.com/",
            },
            "climatologySynthetic": True,
            "completenessPct": 88,
            "limitations": [
                "Weather model output is not an official warning.",
                "Monthly climatology is a synthetic comparison, not a provider product.",
                "River-gauge, official flood warnings and exposure data are not connected.",
            ],
            "notice": "Live weather provider connected. Risk indices remain uncalibrated and are not official warnings.",
            "attribution": "Weather data by Open-Meteo (CC BY 4.0).",
        },
    }


async def get_weather(
    *, lat: float, lon: float, name: str, state: str, location_id: str
) -> dict[str, Any]:
    if LIVE_WEATHER:
        try:
            return await fetch_open_meteo(lat=lat, lon=lon, name=name, state=state, location_id=location_id)
        except Exception as exc:  # network, provider or parsing failure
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
            )
    return generate_synthetic_weather(
        lat=lat, lon=lon, name=name, state=state, location_id=location_id
    )
