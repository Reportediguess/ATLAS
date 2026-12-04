"""Backend tests for the Open-Meteo weather, geocoding and risk wiring.

Run from ``backend``:

    python -m unittest discover -s tests -v

The tests do not make network requests. Provider payloads are synthetic fixtures
mapped through the same pure functions used in production.
"""

from __future__ import annotations

import unittest
from datetime import datetime, timedelta
from unittest.mock import patch

from app.services import geocode_service, weather_service
from app.services.risk_service import compute_all_risks, compute_hazard_risk


def _hourly_times(count: int = 72) -> list[str]:
    start = weather_service.utcnow().astimezone(weather_service.IST).replace(
        tzinfo=None, minute=0, second=0, microsecond=0
    )
    return [(start + timedelta(hours=i)).isoformat(timespec="minutes") for i in range(count)]


def _daily_dates(count: int = 7) -> list[str]:
    start = weather_service.utcnow().astimezone(weather_service.IST).date()
    return [(start + timedelta(days=i)).isoformat() for i in range(count)]


def _payload() -> dict:
    times = _hourly_times()
    n = len(times)
    return {
        "latitude": 19.076,
        "longitude": 72.8777,
        "elevation": 14,
        "current": {
            "time": times[1],
            "temperature_2m": 31.2,
            "apparent_temperature": 34.1,
            "relative_humidity_2m": 70,
            "precipitation": 0.2,
            "rain": 0.2,
            "weather_code": 61,
            "is_day": 1,
            "cloud_cover": 75,
            "pressure_msl": 1008.4,
            "surface_pressure": 1005.0,
            "wind_speed_10m": 18,
            "wind_direction_10m": 225,
            "wind_gusts_10m": 32,
        },
        "hourly": {
            "time": times,
            "temperature_2m": [30.0 + (i % 3) * 0.5 for i in range(n)],
            "relative_humidity_2m": [70 for _ in range(n)],
            "apparent_temperature": [33.0 for _ in range(n)],
            "precipitation": [0.2 for _ in range(n)],
            "rain": [0.2 for _ in range(n)],
            "precipitation_probability": [40 for _ in range(n)],
            "weather_code": [61 for _ in range(n)],
            "cloud_cover": [70 for _ in range(n)],
            "pressure_msl": [1008.0 for _ in range(n)],
            "wind_speed_10m": [18 for _ in range(n)],
            "wind_direction_10m": [225 for _ in range(n)],
            "wind_gusts_10m": [32 for _ in range(n)],
            "soil_moisture_0_to_10cm": [0.31 for _ in range(n)],
            "cape": [900 for _ in range(n)],
            "visibility": [12000 for _ in range(n)],
        },
        "daily": {
            "time": _daily_dates(),
            "weather_code": [61, 3, 0, 2, 61, 63, 1],
            "temperature_2m_max": [32.0, 33.0, 34.0, 33.5, 31.0, 30.0, 32.5],
            "temperature_2m_min": [23.0, 24.0, 24.5, 24.0, 22.0, 22.5, 23.0],
            "precipitation_sum": [4.2, 0.0, 0.0, 0.2, 8.0, 12.4, 0.0],
            "rain_sum": [4.2, 0.0, 0.0, 0.2, 8.0, 12.4, 0.0],
            "precipitation_probability_max": [70, 20, 5, 15, 85, 90, 10],
            "wind_speed_10m_max": [22, 18, 15, 17, 25, 28, 16],
            "sunrise": [f"{d}T06:30" for d in _daily_dates()],
            "sunset": [f"{d}T18:00" for d in _daily_dates()],
        },
    }


def _mapped() -> dict:
    return weather_service._map_open_meteo(
        _payload(), lat=19.076, lon=72.8777, name="Mumbai", state="Maharashtra", location_id="mumbai"
    )


class WeatherMappingTests(unittest.TestCase):
    def test_full_mapping(self):
        mapped = _mapped()
        self.assertEqual(mapped["meta"]["dataMode"], "live")
        self.assertFalse(mapped["meta"]["isSynthetic"])
        self.assertEqual(mapped["meta"]["attribution"], weather_service.OPEN_METEO_ATTRIBUTION)
        self.assertEqual(mapped["meta"]["completenessPct"], 100)
        self.assertEqual(len(mapped["hourly"]), 48)
        self.assertEqual(len(mapped["daily"]), 7)
        self.assertEqual(mapped["current"]["condition"], "Light rain")
        self.assertEqual(mapped["current"]["rainMm"], 0.2)
        self.assertEqual(mapped["current"]["precipitationMm"], 0.2)
        self.assertEqual(mapped["current"]["windDirCompass"], "SW")
        self.assertIsNone(mapped["current"]["uvIndex"])
        self.assertEqual(mapped["daily"][0]["condition"], "Light rain")
        self.assertIsNone(mapped["daily"][0]["humidityPct"])
        self.assertTrue(mapped["hourly"][0]["time"].endswith("Z"))
        self.assertEqual(mapped["meta"]["forecastHorizonHours"], 48)
        self.assertEqual(mapped["meta"]["forecastHorizonDays"], 7)

    def test_missing_variables_are_null_and_reduce_completeness(self):
        payload = _payload()
        payload["current"] = {"time": payload["current"]["time"], "temperature_2m": 28.0}
        payload["daily"] = {}
        mapped = weather_service._map_open_meteo(
            payload, lat=19.076, lon=72.8777, name="Mumbai", state="Maharashtra", location_id="mumbai"
        )
        self.assertIsNone(mapped["current"]["feelsLikeC"])
        self.assertIsNone(mapped["current"]["humidityPct"])
        self.assertIsNone(mapped["current"]["rainfallMm"])
        self.assertLess(mapped["meta"]["completenessPct"], 100)
        self.assertIn("humidityPct", mapped["meta"]["missingVariables"])
        self.assertEqual(len(mapped["daily"]), 0)
        self.assertEqual(len(mapped["hourly"]), 48)

    def test_wmo_conditions(self):
        self.assertEqual(weather_service._wmo_condition(0), "Clear")
        self.assertEqual(weather_service._wmo_condition(61), "Light rain")
        self.assertEqual(weather_service._wmo_condition(95), "Thunderstorm")
        self.assertEqual(weather_service._wmo_condition(None), "Unknown")


class WeatherCacheAndFallbackTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        weather_service.clear_weather_cache()
        self._live = weather_service.LIVE_WEATHER
        weather_service.LIVE_WEATHER = True

    async def asyncTearDown(self):
        weather_service.LIVE_WEATHER = self._live
        weather_service.clear_weather_cache()

    async def test_cache_hit_and_refresh_bypass(self):
        calls = {"n": 0}

        async def fake_fetch(**kwargs):
            calls["n"] += 1
            return weather_service._map_open_meteo(
                _payload(),
                lat=kwargs["lat"],
                lon=kwargs["lon"],
                name=kwargs["name"],
                state=kwargs["state"],
                location_id=kwargs["location_id"],
            )

        with patch.object(weather_service, "fetch_open_meteo", side_effect=fake_fetch):
            first = await weather_service.get_weather(
                lat=19.076, lon=72.8777, name="Mumbai", state="Maharashtra", location_id="mumbai"
            )
            second = await weather_service.get_weather(
                lat=19.076, lon=72.8777, name="Mumbai", state="Maharashtra", location_id="mumbai"
            )
            third = await weather_service.get_weather(
                lat=19.076,
                lon=72.8777,
                name="Mumbai",
                state="Maharashtra",
                location_id="mumbai",
                refresh=True,
            )

        self.assertEqual(calls["n"], 2)
        self.assertFalse(first["meta"]["cache"]["hit"])
        self.assertTrue(second["meta"]["cache"]["hit"])
        self.assertGreaterEqual(second["meta"]["cache"]["ageSeconds"], 0)
        self.assertFalse(third["meta"]["cache"]["hit"])

    async def test_provider_failure_returns_labelled_synthetic_fallback(self):
        async def broken(**kwargs):
            raise RuntimeError("provider down")

        with patch.object(weather_service, "fetch_open_meteo", side_effect=broken):
            result = await weather_service.get_weather(
                lat=19.076, lon=72.8777, name="Mumbai", state="Maharashtra", location_id="mumbai"
            )
        self.assertEqual(result["meta"]["dataMode"], "demo")
        self.assertTrue(result["meta"]["isSynthetic"])
        self.assertTrue(result["meta"]["isFallback"])
        self.assertIn("RuntimeError", result["meta"]["fallbackReason"])
        self.assertIn("synthetic demonstration data", result["meta"]["notice"])


class GeocodeTests(unittest.IsolatedAsyncioTestCase):
    def test_mapping_prefers_india(self):
        payload = {
            "results": [
                {"id": 1, "name": "Kerälä", "latitude": 65.3, "longitude": 26.9, "country": "Finland", "country_code": "FI"},
                {"id": 2, "name": "Mumbai", "latitude": 19.07, "longitude": 72.88, "admin1": "Maharashtra", "country": "India", "country_code": "IN"},
            ]
        }
        results = geocode_service.map_geocode_payload(payload)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["name"], "Mumbai")
        self.assertTrue(results[0]["geocoded"])
        self.assertEqual(results[0]["state"], "Maharashtra")

    def test_mapping_falls_back_to_worldwide(self):
        payload = {
            "results": [
                {"id": 3, "name": "London", "latitude": 51.5, "longitude": -0.12, "country": "United Kingdom", "country_code": "GB"}
            ]
        }
        results = geocode_service.map_geocode_payload(payload)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["name"], "London")

    async def test_geocode_cache(self):
        geocode_service.clear_geocode_cache()
        calls = {"n": 0}

        async def fake_provider(client, name, count, country_code):
            calls["n"] += 1
            return {
                "results": [
                    {"id": 2, "name": "Mumbai", "latitude": 19.07, "longitude": 72.88, "country": "India", "country_code": "IN"}
                ]
            }

        with patch.object(geocode_service, "_provider_search", side_effect=fake_provider):
            first = await geocode_service.search_geocode("Mumbai", 5)
            second = await geocode_service.search_geocode("Mumbai", 5)
        self.assertEqual(calls["n"], 1)
        self.assertFalse(first["meta"]["cache"]["hit"])
        self.assertTrue(second["meta"]["cache"]["hit"])

    async def test_geocode_failure_is_graceful(self):
        geocode_service.clear_geocode_cache()

        async def broken(client, name, count, country_code):
            raise RuntimeError("geocoder down")

        with patch.object(geocode_service, "_provider_search", side_effect=broken):
            result = await geocode_service.search_geocode("Mumbai", 5)
        self.assertEqual(result["results"], [])
        self.assertIn("RuntimeError", result["meta"]["error"])


class RiskWiringTests(unittest.TestCase):
    def test_live_weather_relabels_factor_sources(self):
        risks = compute_all_risks(
            _mapped(),
            {"name": "Mumbai", "state": "Maharashtra", "elevation": 14, "coastal": True},
        )
        self.assertEqual(len(risks), 6)
        for risk in risks:
            self.assertFalse(risk["isProbability"])
            self.assertEqual(risk["dataMode"], "live")
            for factor in risk["factors"]:
                self.assertNotIn("Synthetic", factor["source"])
                self.assertNotIn("synthetic", factor["note"])
                self.assertNotIn("demo weather", factor["note"])
        self.assertNotIn("earthquake", [risk["hazard"] for risk in risks])

    def test_missing_rainfall_reduces_coverage(self):
        minimal = {
            "current": {"tempC": 30, "humidityPct": None},
            "hourly": [{"rainfallMm": None} for _ in range(48)],
            "daily": [],
            "meta": {"dataMode": "live"},
        }
        risk = compute_hazard_risk(
            "flood", minimal, {"name": "Mumbai", "state": "Maharashtra", "elevation": 14, "coastal": True}
        )
        rain = next(f for f in risk["factors"] if f["key"] == "rain24")
        self.assertFalse(rain["available"])
        self.assertLess(risk["coveragePct"], 100)


if __name__ == "__main__":
    unittest.main()
