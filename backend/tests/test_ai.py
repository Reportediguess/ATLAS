"""Tests for the assistant provider layer, offline mode, tools and limits.

Run from ``backend``:

    python -m unittest discover -s tests -v

No test makes a network request. Provider calls are patched, and the database is
a temporary SQLite file.
"""

from __future__ import annotations

import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app import db
from app.config import DEMO_PASSWORD
from app.main import app
from app.services import ai_service, ai_usage
from app.services.ai_tools import execute_tool
from app.services.rag_service import knowledge_stats, retrieve


KOCHI = {
    "id": "kochi",
    "name": "Fort Kochi, Kochi",
    "district": "Ernakulam",
    "state": "Kerala",
    "lat": 9.97,
    "lon": 76.28,
}


class AssistantApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.original_db_path = db.DB_PATH
        db.DB_PATH = Path(cls.tmp.name) / "atlas-ai-test.db"
        db.init_db()
        cls.client = TestClient(app)
        cls.user_token = cls._login("demo.user@atlas.ai")
        cls.volunteer_token = cls._login("demo.volunteer@atlas.ai")

    @classmethod
    def tearDownClass(cls):
        cls.client.close()
        db.DB_PATH = cls.original_db_path
        cls.tmp.cleanup()

    @classmethod
    def _login(cls, email: str) -> str:
        response = cls.client.post("/api/auth/login", json={"email": email, "password": DEMO_PASSWORD})
        assert response.status_code == 200, response.text
        return response.json()["token"]

    def setUp(self):
        ai_usage.reset_rate_limits()
        with db.db_session() as conn:
            conn.execute("DELETE FROM ai_usage")
            conn.execute("DELETE FROM ai_events")

    def _post(self, payload: dict, token: str | None = None):
        headers = {"Authorization": f"Bearer {token or self.user_token}"}
        return self.client.post("/api/ai/chat", headers=headers, json=payload)

    # -- authentication and validation ------------------------------------

    def test_chat_requires_authentication(self):
        response = self.client.post("/api/ai/chat", json={"message": "Hello"})
        self.assertEqual(response.status_code, 401)

    def test_stream_requires_authentication(self):
        response = self.client.post("/api/ai/chat/stream", json={"message": "Hello"})
        self.assertEqual(response.status_code, 401)

    def test_status_is_public_and_discloses_offline_mode(self):
        response = self.client.get("/api/ai/status")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIn("isGenerative", body)
        self.assertIn("offlineMode", body)
        self.assertGreaterEqual(body["knowledge"]["documents"], 8)

    def test_message_length_is_bounded(self):
        response = self._post({"message": "x" * 5000})
        self.assertEqual(response.status_code, 422)

    def test_context_size_is_bounded(self):
        response = self._post({"message": "Hello", "context": {"padding": "x" * 20000}})
        self.assertEqual(response.status_code, 413)

    def test_long_history_is_trimmed_not_rejected(self):
        history = [
            {"role": "user" if index % 2 == 0 else "assistant", "content": "x" * 1500}
            for index in range(12)
        ]
        response = self._post({"message": "Hello", "history": history})
        self.assertEqual(response.status_code, 200, response.text)

    # -- offline knowledge mode ------------------------------------------

    def test_offline_mode_is_honestly_labelled(self):
        response = self._post({"message": "What is the capital of France?"})
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertFalse(body["isGenerative"])
        self.assertEqual(body["engine"], "offline-knowledge")
        self.assertIn("offline knowledge mode", body["reply"].lower())
        self.assertFalse(body["usedFallback"])
        self.assertTrue(body["offline"])

    def test_offline_hindi_answer(self):
        response = self._post({"message": "बाढ़ में क्या सावधानी रखें?"})
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["language"], "hi")
        self.assertFalse(body["isGenerative"])
        self.assertTrue(any("\u0900" <= char <= "\u097F" for char in body["reply"]))

    def test_offline_math_is_computed_locally(self):
        response = self._post({"message": "What is 17*23+5?"})
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertIn("396", body["reply"])
        self.assertIn("calculator", body["engineLabel"].lower())

    def test_offline_rag_answer_has_sources(self):
        response = self._post({"message": "What should I do during a flood?"})
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertGreaterEqual(len(body["sources"]), 1)
        self.assertTrue(any("flood" in (source.get("title") or "").lower() for source in body["sources"]))

    # -- provider success and failures ------------------------------------

    def test_generative_provider_success_is_labelled(self):
        async def fake_post(payload):
            return {
                "choices": [{"message": {"content": "Paris is the capital of France."}}],
                "usage": {"total_tokens": 12},
            }

        with patch.object(ai_service, "LLM_API_KEY", "test-key"), patch.object(
            ai_service, "LLM_MODEL", "test-model"
        ), patch.object(ai_service, "_post_chat", new=AsyncMock(side_effect=fake_post)):
            response = self._post({"message": "What is the capital of France?"})

        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertTrue(body["isGenerative"])
        self.assertEqual(body["engine"], "generative")
        self.assertIn("test-model", body["engineLabel"])
        self.assertIn("Paris", body["reply"])
        self.assertGreaterEqual(body["usage"]["requestsToday"], 1)

    def test_provider_timeout_falls_back_and_is_labelled(self):
        with patch.object(ai_service, "LLM_API_KEY", "test-key"), patch.object(
            ai_service, "LLM_MODEL", "test-model"
        ), patch.object(
            ai_service,
            "_post_chat",
            new=AsyncMock(side_effect=ai_service.ProviderTimeout("provider timed out")),
        ):
            response = self._post({"message": "What is the weather?"})

        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertFalse(body["isGenerative"])
        self.assertTrue(body["usedFallback"])
        self.assertIn("fallback", body["engineLabel"].lower())
        self.assertIn("local knowledge base", body["notice"].lower())

    def test_invalid_credentials_fall_back_and_are_labelled(self):
        with patch.object(ai_service, "LLM_API_KEY", "bad-key"), patch.object(
            ai_service, "LLM_MODEL", "test-model"
        ), patch.object(
            ai_service,
            "_post_chat",
            new=AsyncMock(side_effect=ai_service.ProviderAuthError("rejected")),
        ):
            response = self._post({"message": "Hello"})

        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertTrue(body["usedFallback"])
        self.assertIn("credentials", body["engineLabel"].lower())

    # -- limits -----------------------------------------------------------

    def test_per_minute_rate_limit(self):
        with patch.object(ai_usage, "AI_RATE_LIMIT_PER_MINUTE", 2):
            first = self._post({"message": "Hello"})
            second = self._post({"message": "Hello again"})
            third = self._post({"message": "One too many"})
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(third.status_code, 429)
        self.assertIn("Retry-After", third.headers)

    def test_daily_limit(self):
        with patch.object(ai_usage, "AI_DAILY_LIMIT", 1):
            first = self._post({"message": "Hello"})
            second = self._post({"message": "Hello again"})
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 429)
        self.assertIn("daily", second.json()["detail"].lower())

    # -- streaming --------------------------------------------------------

    def test_stream_offline_emits_meta_delta_done(self):
        response = self.client.post(
            "/api/ai/chat/stream",
            headers={"Authorization": f"Bearer {self.user_token}"},
            json={"message": "What should I do during a flood?"},
        )
        self.assertEqual(response.status_code, 200, response.text)
        text = response.text
        self.assertIn("event: meta", text)
        self.assertIn("event: delta", text)
        self.assertIn("event: done", text)
        self.assertIn('"isGenerative": false', text)

    def test_stream_provider_deltas(self):
        async def fake_stream(messages, allow_tools):
            yield {"type": "delta", "text": "Hello "}
            yield {"type": "delta", "text": "world"}

        with patch.object(ai_service, "LLM_API_KEY", "test-key"), patch.object(
            ai_service, "LLM_MODEL", "test-model"
        ), patch.object(ai_service, "_stream_completion", new=fake_stream):
            response = self.client.post(
                "/api/ai/chat/stream",
                headers={"Authorization": f"Bearer {self.user_token}"},
                json={"message": "Hello"},
            )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIn("Hello world", response.text)
        self.assertIn('"isGenerative": true', response.text)

    # -- tool permission boundaries ---------------------------------------

    def test_volunteer_status_tool_is_scoped_to_the_caller(self):
        created = self.client.post(
            "/api/sos",
            headers={"Authorization": f"Bearer {self.user_token}"},
            json={
                "client_id": "ai-tool-scope-0001",
                "hazard_type": "Flood",
                "severity": "high",
                "people": 1,
                "need": "Test request for tool scoping.",
                "consent_location": False,
                "location": KOCHI,
                "created_at_client": "2026-12-04T10:00:00.000Z",
            },
        )
        self.assertEqual(created.status_code, 201, created.text)
        sos_id = created.json()["id"]

        owner = self.client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {self.user_token}"}
        ).json()["user"]
        volunteer = self.client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {self.volunteer_token}"}
        ).json()["user"]

        owner_result = asyncio.run(execute_tool("get_volunteer_request_status", {}, owner))
        volunteer_result = asyncio.run(execute_tool("get_volunteer_request_status", {}, volunteer))

        self.assertTrue(owner_result["ok"])
        self.assertTrue(
            any(item["reference"] == sos_id[:12] for item in owner_result["data"]["sos"]),
            owner_result,
        )
        self.assertTrue(volunteer_result["ok"])
        self.assertFalse(
            any(item["reference"] == sos_id[:12] for item in volunteer_result["data"]["sos"]),
            volunteer_result,
        )
        encoded = json.dumps(owner_result, ensure_ascii=False)
        self.assertNotIn('"lat"', encoded)
        self.assertNotIn('"lon"', encoded)
        self.assertNotIn('"contactPhone"', encoded)

    def test_tool_rejects_unresolvable_place(self):
        owner = self.client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {self.user_token}"}
        ).json()["user"]

        async def empty_search(query, count=1):
            return {"results": [], "meta": {"error": None}}

        with patch("app.services.ai_tools.search_geocode", new=AsyncMock(side_effect=empty_search)):
            result = asyncio.run(execute_tool("get_disaster_risk", {"location": "Nowhere-at-all"}, owner))
        self.assertFalse(result["ok"])
        self.assertIn("could not resolve", result["error"].lower())


class AssistantKnowledgeTests(unittest.TestCase):
    def test_knowledge_index_is_populated(self):
        stats = knowledge_stats()
        self.assertGreaterEqual(stats["documents"], 8)
        self.assertGreater(stats["chunks"], 20)
        self.assertGreaterEqual(stats["historyRecords"], 5)
        self.assertGreaterEqual(stats["alertSamples"], 4)

    def test_retrieval_returns_attributed_flood_guidance(self):
        passages = retrieve("flood safety moving water", k=3, kinds={"knowledge"})
        self.assertGreaterEqual(len(passages), 1)
        self.assertTrue(all(passage["source"] for passage in passages))
        self.assertTrue(any("flood" in passage["title"].lower() for passage in passages))

    def test_hindi_retrieval_uses_bundled_guidance(self):
        passages = retrieve("बाढ़ में सुरक्षा", k=3, kinds={"knowledge"})
        self.assertGreaterEqual(len(passages), 1)

    def test_safe_calculator_rejects_code(self):
        self.assertIsNone(ai_service.safe_calculate("__import__('os').system('dir')"))
        self.assertIsNone(ai_service.safe_calculate("2 +"))
        self.assertEqual(ai_service.safe_calculate("10 / 4"), "2.5")

    def test_safe_calculator_handles_percentages(self):
        self.assertEqual(ai_service.safe_calculate("What is 12.5% of 240?"), "30")
        self.assertEqual(ai_service.safe_calculate("240 का 12.5% कितना है?"), "30")


if __name__ == "__main__":
    unittest.main()
