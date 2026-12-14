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


def _float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, str(default)))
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

LIVE_WEATHER = _bool("ATLAS_LIVE_WEATHER", True)
OPEN_METEO_BASE = os.getenv("ATLAS_OPEN_METEO_BASE", "https://api.open-meteo.com/v1")
OPEN_METEO_GEOCODING_BASE = os.getenv(
    "ATLAS_OPEN_METEO_GEOCODING_BASE", "https://geocoding-api.open-meteo.com/v1"
)
WEATHER_TIMEOUT_SECONDS = _int("ATLAS_WEATHER_TIMEOUT", 8)
WEATHER_CACHE_SECONDS = _int("ATLAS_WEATHER_CACHE_SECONDS", 600)
GEOCODE_CACHE_SECONDS = _int("ATLAS_GEOCODE_CACHE_SECONDS", 86400)
OPEN_METEO_ATTRIBUTION = "Weather data by Open-Meteo (CC BY 4.0)"
OPEN_METEO_URL = "https://open-meteo.com/"

LLM_API_KEY = os.getenv("ATLAS_LLM_API_KEY", "").strip()
LLM_BASE_URL = os.getenv("ATLAS_LLM_BASE_URL", "https://api.openai.com/v1").rstrip("/")
LLM_MODEL = os.getenv("ATLAS_LLM_MODEL", "").strip()
LLM_TIMEOUT_SECONDS = _int("ATLAS_LLM_TIMEOUT", 30)
LLM_MAX_TOKENS = _int("ATLAS_LLM_MAX_TOKENS", 900)
LLM_TEMPERATURE = _float("ATLAS_LLM_TEMPERATURE", 0.3)
LLM_STREAM = _bool("ATLAS_LLM_STREAM", True)
LLM_TOOLS = _bool("ATLAS_LLM_TOOLS", True)
LLM_EMBEDDING_MODEL = os.getenv("ATLAS_LLM_EMBEDDING_MODEL", "").strip()

# A local OpenAI-compatible server (for example Ollama at
# http://127.0.0.1:11434/v1) can be used by pointing ATLAS_LLM_BASE_URL at it.
# This value is informational and is shown in the status endpoint.
LOCAL_LLM_BASE_URL = os.getenv("ATLAS_LOCAL_LLM_BASE_URL", "http://127.0.0.1:11434/v1").rstrip("/")

# Ollama's OpenAI-compatible endpoint cannot disable a reasoning model's
# thinking pass or set its context window. For a loopback Ollama on its default
# port the backend uses Ollama's native /api/chat instead (think: false and a
# larger num_ctx), which avoids empty answers from reasoning-only responses.
OLLAMA_NATIVE = _bool("ATLAS_OLLAMA_NATIVE", True)
OLLAMA_PORT = _int("ATLAS_OLLAMA_PORT", 11434)
OLLAMA_NUM_CTX = _int("ATLAS_OLLAMA_NUM_CTX", 8192)

# Assistant request limits. These apply per authenticated user.
AI_MAX_MESSAGE_CHARS = _int("ATLAS_AI_MAX_MESSAGE_CHARS", 4000)
AI_MAX_HISTORY_MESSAGES = _int("ATLAS_AI_MAX_HISTORY_MESSAGES", 12)
AI_MAX_CONTEXT_CHARS = _int("ATLAS_AI_MAX_CONTEXT_CHARS", 14000)
AI_MAX_TOOL_ROUNDS = _int("ATLAS_AI_MAX_TOOL_ROUNDS", 3)
# Prompt-side budgets. Ollama serves qwen3.5:0.8b with a 4096-token context by
# default, so the assembled prompt must stay well below that even though the
# API accepts a larger dashboard payload. Raise these for long-context models.
AI_PROMPT_CONTEXT_CHARS = _int("ATLAS_AI_PROMPT_CONTEXT_CHARS", 3200)
AI_PROMPT_HISTORY_CHARS = _int("ATLAS_AI_PROMPT_HISTORY_CHARS", 1500)
AI_PROMPT_REFERENCE_CHARS = _int("ATLAS_AI_PROMPT_REFERENCE_CHARS", 1100)
AI_RATE_LIMIT_PER_MINUTE = _int("ATLAS_AI_RATE_LIMIT_PER_MINUTE", 10)
AI_DAILY_LIMIT = _int("ATLAS_AI_DAILY_LIMIT", 250)
AI_USAGE_RETENTION_DAYS = _int("ATLAS_AI_USAGE_RETENTION_DAYS", 30)

DEMO_PASSWORD = os.getenv("ATLAS_DEMO_PASSWORD", "AtlasDemo#2026")

FRONTEND_DIST = Path(os.getenv("ATLAS_FRONTEND_DIST", str(BASE_DIR.parent / "frontend" / "dist"))).resolve()

DISCLAIMER = (
    "ATLAS AI is a demonstration disaster-intelligence interface. It is not an official warning "
    "service and does not replace IMD, NDMA, CWC, INCOIS, NCS or local emergency responders. "
    "Demonstration data is synthetic or curated and is labelled accordingly."
)
