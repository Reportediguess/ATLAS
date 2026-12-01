"""Demonstration alert bulletins."""

from __future__ import annotations

from fastapi import APIRouter

from ..data import ALERT_META, demo_alerts

router = APIRouter(tags=["alerts"])


@router.get("/alerts")
def alerts():
    return {
        "alerts": demo_alerts(),
        "meta": {**ALERT_META, "count": len(demo_alerts())},
    }
