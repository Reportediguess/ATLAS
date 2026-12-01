"""ATLAS AI backend configuration.

Values are read from environment variables (optionally loaded from backend/.env).
There are no hidden defaults that enable live data or a generative model: those
features must be switched on explicitly and are labelled in API responses.
"""

from __future__ import annotations

import os
from pathlib import Path

try:  # python-dotenv is optional at runtime
    from dotenv import load_dotenv
except Exception:  # pragma: no cover - dependency is listed in requirements
    load_dotenv = None

BASE_DIR = Path(__file__).resolve().parent.parent
if load_dotenv:
    load_dotenv(BASE_DIR / ".env")


def _bool(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except ValueError:
        return default


BASE_URL = os.getenv("ATLAS_PUBLIC_URL", "http://127.0.0.1:8000").rstrip("/")
SECRET_KEY = os.getenv("ATLAS_SECRET_KEY", "atlas-dev-only-change-me")
TOKEN_TTL_MINUTES = _int("ATLAS_TOKEN_TTL_MINUTES", 720)

DB_PATH = Path(os.getenv("ATLAS_DB_PATH", str(BASE_DIR / "atlas.db"))).resolve()

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "ATLAS_CORS_ORIGINS",
        "http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:4173,http://localhost:4173",
    ).split(",")
    if origin.strip()
]

LIVE_WEATHER = _bool("ATLAS_LIVE_WEATHER", False)
OPEN_METEO_BASE = os.getenv("ATLAS_OPEN_METEO_BASE", "https://api.open-meteo.com/v1")
WEATHER_TIMEOUT_SECONDS = _int("ATLAS_WEATHER_TIMEOUT", 8)

LLM_API_KEY = os.getenv("ATLAS_LLM_API_KEY", "").strip()
LLM_BASE_URL = os.getenv("ATLAS_LLM_BASE_URL", "https://api.openai.com/v1").rstrip("/")
LLM_MODEL = os.getenv("ATLAS_LLM_MODEL", "").strip()
LLM_TIMEOUT_SECONDS = _int("ATLAS_LLM_TIMEOUT", 30)

DEMO_PASSWORD = os.getenv("ATLAS_DEMO_PASSWORD", "AtlasDemo#2026")

FRONTEND_DIST = Path(os.getenv("ATLAS_FRONTEND_DIST", str(BASE_DIR.parent / "frontend" / "dist"))).resolve()

DISCLAIMER = (
    "ATLAS AI is a demonstration disaster-intelligence interface. It is not an official warning "
    "service and does not replace IMD, NDMA, CWC, INCOIS, NCS or local emergency responders. "
    "Demonstration data is synthetic or curated and is labelled accordingly."
)
