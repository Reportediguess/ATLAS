"""Assistant chat endpoint."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..services.ai_service import chat_reply, engine_status

router = APIRouter(prefix="/ai", tags=["assistant"])


class ChatPayload(BaseModel):
    message: str = Field(min_length=1, max_length=1200)
    language: str = Field(default="en", max_length=10)
    context: dict[str, Any] = Field(default_factory=dict)


@router.post("/chat")
async def chat(payload: ChatPayload):
    result = await chat_reply(
        message=payload.message.strip(),
        language=payload.language,
        context=payload.context,
    )
    return {**result, "isDemo": True}


@router.get("/status")
def status():
    return {**engine_status(), "isDemo": True}
