"""Authenticated assistant endpoints.

Security posture:

* Every chat request requires a signed-in user.
* Per-user minute and daily limits are enforced before any provider call.
* Message, history and context sizes are bounded.
* Only counts and timing are persisted; message text is never stored.
* The provider key stays on the backend.
* The streaming endpoint uses the same checks and records usage when it ends.
"""

from __future__ import annotations

import json
import time
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from ..config import AI_MAX_CONTEXT_CHARS, AI_MAX_HISTORY_MESSAGES, AI_MAX_MESSAGE_CHARS
from ..deps import current_user
from ..services.ai_service import (
    ProviderError,
    browser_system_prompt,
    chat_reply,
    live_engine_status,
    stream_chat,
)
from ..services.ai_usage import check_rate_limit, record_usage, usage_snapshot
from ..services.rag_service import knowledge_stats, retrieve, sources as rag_sources

router = APIRouter(prefix="/ai", tags=["assistant"])

SSE_HEADERS = {
    "Cache-Control": "no-cache, no-store",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


class HistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatPayload(BaseModel):
    message: str = Field(min_length=1, max_length=AI_MAX_MESSAGE_CHARS)
    language: str = Field(default="en", max_length=10)
    context: dict[str, Any] = Field(default_factory=dict)
    history: list[HistoryMessage] = Field(default_factory=list, max_length=AI_MAX_HISTORY_MESSAGES)
    conversationId: str | None = Field(default=None, max_length=80)


def _validate_sizes(payload: ChatPayload) -> None:
    context_json = json.dumps(payload.context or {}, ensure_ascii=False, default=str)
    if len(context_json) > AI_MAX_CONTEXT_CHARS:
        raise HTTPException(
            status_code=413,
            detail=(
                f"The dashboard context is too large ({len(context_json)} characters). "
                f"The limit is {AI_MAX_CONTEXT_CHARS} characters."
            ),
        )


def _history(payload: ChatPayload) -> list[dict[str, str]]:
    return [{"role": item.role, "content": item.content} for item in payload.history]


@router.post("/chat")
async def chat(payload: ChatPayload, user: dict = Depends(current_user)):
    _validate_sizes(payload)
    check_rate_limit(user["id"])
    started = time.monotonic()
    ok = True
    result: dict[str, Any]
    try:
        result = await chat_reply(
            message=payload.message.strip(),
            language=payload.language,
            context=payload.context,
            history=_history(payload),
            user=user,
        )
    except ProviderError as exc:
        ok = False
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                f"The configured AI model is unavailable: {exc} "
                "No fallback answer was generated. Check that Ollama is running and the "
                "configured model is installed, then retry."
            ),
        ) from exc
    except Exception:
        ok = False
        raise
    finally:
        duration = round((time.monotonic() - started) * 1000)
        if ok:
            # ``result`` may be unbound if the call raised; the guard above
            # prevents that path from reaching here.
            record_usage(
                user["id"],
                engine=str(result.get("engine") or "unknown"),
                model=str(result.get("model") or ""),
                duration_ms=duration,
                ok=ok,
                tokens=max(1, len(str(result.get("reply") or "")) // 4),
            )
    return {**result, "usage": usage_snapshot(user["id"]), "isDemo": True}


@router.post("/chat/stream")
async def chat_stream(payload: ChatPayload, user: dict = Depends(current_user)):
    _validate_sizes(payload)
    check_rate_limit(user["id"])

    async def event_generator():
        started = time.monotonic()
        engine = "offline-knowledge"
        model = ""
        ok = True
        try:
            async for event in stream_chat(
                message=payload.message.strip(),
                language=payload.language,
                context=payload.context,
                history=_history(payload),
                user=user,
            ):
                if event.get("type") == "done":
                    engine = str(event.get("engine") or engine)
                    model = str(event.get("model") or "")
                if event.get("type") == "error":
                    ok = False
                data = json.dumps(event, ensure_ascii=False, default=str)
                yield f"event: {event.get('type', 'message')}\ndata: {data}\n\n"
        except Exception as exc:  # last-resort guard: never leave the stream hanging
            ok = False
            error = {
                "type": "error",
                "message": f"The assistant stream failed ({type(exc).__name__}). Please retry.",
            }
            yield f"event: error\ndata: {json.dumps(error)}\n\n"
        finally:
            record_usage(
                user["id"],
                engine=engine,
                model=model,
                duration_ms=round((time.monotonic() - started) * 1000),
                ok=ok,
                tokens=0,
            )

    return StreamingResponse(event_generator(), media_type="text/event-stream", headers=SSE_HEADERS)


@router.get("/status")
async def assistant_status():
    status_payload = await live_engine_status()
    return {
        **status_payload,
        "knowledge": knowledge_stats(),
        "notice": (
            "No provider is configured, so ATLAS answers in offline knowledge mode from bundled "
            "material and the dashboard context. It never presents that as a language-model answer."
            if status_payload["offlineMode"]
            else (
                f"Configured model: {status_payload['model']}. The browser talks only to the ATLAS "
                "backend; the provider endpoint stays on the server."
                if status_payload.get("reachable") is not False
                else (
                    f"The configured model ({status_payload['model']}) is not reachable right now. "
                    "ATLAS will report the connection error instead of substituting a prewritten answer."
                )
            )
        ),
        "isDemo": True,
    }


class KnowledgeQuery(BaseModel):
    """Bounded query for the retrieval-only endpoint used by browser models."""

    query: str = Field(min_length=2, max_length=2000)
    k: int = Field(default=4, ge=1, le=8)
    language: str = Field(default="en", max_length=10)


@router.post("/knowledge/retrieve")
async def knowledge_retrieve(payload: KnowledgeQuery, user: dict = Depends(current_user)):
    """Return only relevant public knowledge, history and sample-bulletin chunks.

    This endpoint is deliberately retrieval-only. It never calls a language
    model, never accepts arbitrary SQL, and restricts the index to the public
    ``knowledge``, ``history`` and ``alert`` collections. Private SOS, medical,
    contact, user and volunteer records are not part of the RAG index and cannot
    be reached through this route.
    """
    query = payload.query.strip()
    passages = retrieve(
        query,
        k=payload.k,
        kinds={"knowledge", "history", "alert"},
    )
    return {
        "query": query[:500],
        "passages": passages,
        "sources": rag_sources(passages),
        "knowledge": knowledge_stats(),
        "retrieval": "local-tfidf-plus-hashing-embedding",
        "isDemo": True,
    }


@router.get("/prompt")
async def browser_prompt():
    """Public ATLAS instructions for a browser-hosted model.

    Contains no credentials, endpoints or private data. It mirrors the policies
    the backend applies to its own provider so browser generation keeps the
    same personality, privacy and honesty rules.
    """
    return {
        "systemPrompt": browser_system_prompt(),
        "retrievalKinds": ["knowledge", "history", "alert"],
        "maxRetrievedPassages": 8,
        "isDemo": True,
    }


@router.get("/usage")
def usage(user: dict = Depends(current_user)):
    return {**usage_snapshot(user["id"]), "isDemo": True}
