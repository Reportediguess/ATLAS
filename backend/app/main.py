"""ATLAS AI backend application.

Run from the ``backend`` directory:

    uvicorn app.main:app --reload --port 8000

The API is mounted under ``/api`` to match the Vite dev proxy. If a built
frontend exists in ``frontend/dist`` it is also served at ``/``.
"""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import CORS_ORIGINS, DISCLAIMER, FRONTEND_DIST, LIVE_WEATHER
from .data import ALERT_META, DISASTER_META
from .db import init_db
from .routers import ai, alerts, auth, disasters, geocode, notifications, requests, risk, sos, volunteers, weather
from .services.ai_service import engine_status
from .services.risk_service import risk_meta
from .utils import iso


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="ATLAS AI demonstration backend",
    description=(
        "Disaster-intelligence demonstration API. No official warning feed, emergency dispatch "
        "or generative model is enabled by default. All demonstration data is labelled."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for module in (auth, weather, geocode, risk, alerts, disasters, volunteers, requests, sos, notifications, ai):
    app.include_router(module.router, prefix="/api")


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "atlas-ai-backend",
        "version": "1.0.0",
        "time": iso(),
        "weather": "live-provider" if LIVE_WEATHER else "synthetic-demo",
        "ai": engine_status(),
        "risk": {"engine": risk_meta()["engine"], "isProbability": False, "calibrated": False},
        "alerts": {"isDemo": ALERT_META["isDemo"], "official": ALERT_META["official"]},
        "disasters": {"isDemo": DISASTER_META["isDemo"]},
        "emergencyDelivery": "not connected",
        "disclaimer": DISCLAIMER,
    }


@app.get("/api")
def api_index():
    return {
        "name": "ATLAS AI demonstration API",
        "docs": "/docs",
        "health": "/api/health",
        "disclaimer": DISCLAIMER,
        "endpoints": [
            "/api/auth/login",
            "/api/auth/register",
            "/api/auth/me",
            "/api/weather",
            "/api/geocode",
            "/api/risk",
            "/api/alerts",
            "/api/disasters",
            "/api/volunteers",
            "/api/requests",
            "/api/sos",
            "/api/sos/inbox",
            "/api/notifications",
            "/api/ai/chat",
            "/api/ai/chat/stream",
            "/api/ai/status",
            "/api/ai/usage",
        ],
    }


# Serve a production frontend build when present. API routes are registered first.
if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def spa(full_path: str):
        candidate = (FRONTEND_DIST / full_path).resolve()
        if (
            full_path
            and candidate.is_file()
            and FRONTEND_DIST.resolve() in candidate.parents
        ):
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
