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
        # Tests must not depend on the developer's local .env: default every
        # test to the explicit offline mode and let each provider test opt in.
        model_patch = patch.object(ai_service, "LLM_MODEL", "")
        key_patch = patch.object(ai_service, "LLM_API_KEY", "")
        model_patch.start()
        key_patch.start()
        self.addCleanup(model_patch.stop)
        self.addCleanup(key_patch.stop)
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

    # -- browser model retrieval-only endpoint ----------------------------

    def test_retrieval_requires_authentication(self):
        response = self.client.post("/api/ai/knowledge/retrieve", json={"query": "flood"})
        self.assertEqual(response.status_code, 401)

    def test_retrieval_returns_relevant_public_chunks_with_sources(self):
        response = self.client.post(
            "/api/ai/knowledge/retrieve",
            headers={"Authorization": f"Bearer {self.user_token}"},
            json={"query": "What should I do during a flood?", "k": 3},
        )
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertLessEqual(len(body["passages"]), 3)
        self.assertGreaterEqual(len(body["passages"]), 1)
        self.assertTrue(all(item["kind"] in {"knowledge", "history", "alert"} for item in body["passages"]))
        self.assertGreaterEqual(len(body["sources"]), 1)
        self.assertTrue(
            any("flood" in (source.get("title") or "").lower() for source in body["sources"]),
            body["sources"],
        )
        # Attribution fields must survive so the browser can cite the source.
        self.assertTrue(all("source" in item and "title" in item for item in body["passages"]))

    def test_retrieval_query_and_result_count_are_bounded(self):
        headers = {"Authorization": f"Bearer {self.user_token}"}
        too_long = self.client.post(
            "/api/ai/knowledge/retrieve", headers=headers, json={"query": "x" * 2001}
        )
        self.assertEqual(too_long.status_code, 422)
        too_many = self.client.post(
            "/api/ai/knowledge/retrieve", headers=headers, json={"query": "flood", "k": 50}
        )
        self.assertEqual(too_many.status_code, 422)
        too_few = self.client.post(
            "/api/ai/knowledge/retrieve", headers=headers, json={"query": "flood", "k": 0}
        )
        self.assertEqual(too_few.status_code, 422)

    def test_retrieval_returns_no_matches_for_unrelated_private_terms(self):
        headers = {"Authorization": f"Bearer {self.volunteer_token}"}
        response = self.client.post(
            "/api/ai/knowledge/retrieve",
            headers=headers,
            json={"query": "patient medical record phone number zzzqqq", "k": 4},
        )
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertTrue(all(item["kind"] in {"knowledge", "history", "alert"} for item in body["passages"]))
        serialized = json.dumps(body).lower()
        for forbidden in ("authorization", "password", "token", "medical record of"):
            self.assertNotIn(forbidden, serialized)

    def test_browser_prompt_exposes_policies_without_credentials(self):
        response = self.client.get("/api/ai/prompt")
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        prompt = body["systemPrompt"]
        self.assertIn("You are ATLAS", prompt)
        self.assertIn("Privacy rules", prompt)
        self.assertIn("Browser deployment rules", prompt)
        self.assertEqual(sorted(body["retrievalKinds"]), ["alert", "history", "knowledge"])
        for secret in ("LLM_API_KEY", "ATLAS_LLM_API_KEY", "sk-", "Bearer "):
            self.assertNotIn(secret, prompt)

    def test_status_is_public_and_discloses_offline_mode(self):
        response = self.client.get("/api/ai/status")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIn("isGenerative", body)
        self.assertIn("offlineMode", body)
        self.assertGreaterEqual(body["knowledge"]["documents"], 8)

    def test_status_reports_unreachable_provider_honestly(self):
        with patch.object(ai_service, "LLM_MODEL", "qwen-test"), patch.object(
            ai_service, "LLM_API_KEY", ""
        ), patch.object(ai_service, "LLM_BASE_URL", "http://127.0.0.1:11434/v1"), patch.object(
            ai_service,
            "_probe_provider",
            new=AsyncMock(
                return_value={"reachable": False, "modelAvailable": None, "probeError": "ConnectError"}
            ),
        ):
            response = self.client.get("/api/ai/status")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertFalse(body["isGenerative"])
        self.assertEqual(body["engine"], "provider-unreachable")
        self.assertIs(body["reachable"], False)
        self.assertIn("not reachable", body["notice"].lower())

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

    def test_local_provider_needs_no_api_key(self):
        with patch.object(ai_service, "LLM_API_KEY", ""), patch.object(
            ai_service, "LLM_MODEL", "llama3.1"
        ), patch.object(ai_service, "LLM_BASE_URL", "http://127.0.0.1:11434/v1"):
            self.assertTrue(ai_service.provider_configured())
            self.assertNotIn("Authorization", ai_service._headers())
            status = ai_service.engine_status()
            self.assertTrue(status["isGenerative"])
            self.assertEqual(status["provider"], "local-openai-compatible")

    def test_provider_timeout_returns_honest_error_without_fallback(self):
        with patch.object(ai_service, "LLM_API_KEY", "test-key"), patch.object(
            ai_service, "LLM_MODEL", "test-model"
        ), patch.object(
            ai_service,
            "_post_chat",
            new=AsyncMock(side_effect=ai_service.ProviderTimeout("provider timed out")),
        ):
            response = self._post({"message": "What is the weather?"})

        self.assertEqual(response.status_code, 503, response.text)
        detail = response.json()["detail"].lower()
        self.assertIn("unavailable", detail)
        self.assertIn("no fallback answer was generated", detail)
        self.assertNotIn("knowledge base", detail)

    def test_invalid_credentials_return_honest_error_without_fallback(self):
        with patch.object(ai_service, "LLM_API_KEY", "bad-key"), patch.object(
            ai_service, "LLM_MODEL", "test-model"
        ), patch.object(
            ai_service,
            "_post_chat",
            new=AsyncMock(
                side_effect=ai_service.ProviderAuthError(
                    "The model provider rejected the configured credentials."
                )
            ),
        ):
            response = self._post({"message": "Hello"})

        self.assertEqual(response.status_code, 503, response.text)
        self.assertIn("credentials", response.json()["detail"].lower())

    def test_stream_provider_failure_emits_error_not_offline_text(self):
        async def failing_stream(messages, allow_tools):
            raise ai_service.ProviderError("connection refused")
            yield  # pragma: no cover - keeps this an async generator

        with patch.object(ai_service, "LLM_API_KEY", "test-key"), patch.object(
            ai_service, "LLM_MODEL", "test-model"
        ), patch.object(ai_service, "_stream_completion", new=failing_stream):
            response = self.client.post(
                "/api/ai/chat/stream",
                headers={"Authorization": f"Bearer {self.user_token}"},
                json={"message": "Hello"},
            )

        self.assertEqual(response.status_code, 200, response.text)
        self.assertIn("event: error", response.text)
        self.assertIn("No fallback answer was generated", response.text)
        self.assertNotIn("offline knowledge mode", response.text.lower())

    def test_system_prompt_is_the_first_message_and_omits_private_fields(self):
        captured: list[list[dict]] = []

        async def fake_post(payload):
            captured.append(payload["messages"])
            return {
                "choices": [{"message": {"content": "ok"}}],
                "usage": {"total_tokens": 3},
            }

        with patch.object(ai_service, "LLM_API_KEY", "test-key"), patch.object(
            ai_service, "LLM_MODEL", "test-model"
        ), patch.object(ai_service, "_post_chat", new=AsyncMock(side_effect=fake_post)):
            response = self._post(
                {
                    "message": "What is the risk right now?",
                    "context": {
                        "risk": 61,
                        "hazard": "flood",
                        "email": "private@example.com",
                        "phone": "+91-9999999999",
                        "sos": {"need": "private medical detail"},
                        "lat": 9.97,
                        "lon": 76.28,
                    },
                    "history": [
                        {"role": "user", "content": "Earlier question"},
                        {"role": "assistant", "content": "Earlier answer"},
                    ],
                }
            )

        self.assertEqual(response.status_code, 200, response.text)
        messages = captured[0]
        self.assertEqual(messages[0]["role"], "system")
        self.assertIn("You are ATLAS, an intelligent disaster-management assistant", messages[0]["content"])
        self.assertIn("disaster-management", messages[0]["content"])
        self.assertEqual(messages[1], {"role": "user", "content": "Earlier question"})
        self.assertEqual(messages[2], {"role": "assistant", "content": "Earlier answer"})
        self.assertEqual(messages[-1], {"role": "user", "content": "What is the risk right now?"})
        system_text = messages[0]["content"]
        self.assertIn("61", system_text)
        self.assertNotIn("private@example.com", system_text)
        self.assertNotIn("9999999999", system_text)
        self.assertNotIn("private medical detail", system_text)
        self.assertNotIn('"lat"', system_text)
        self.assertNotIn('"lon"', system_text)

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

    def test_dashboard_context_is_compact_and_valid_json(self):
        context = {
            "location": {"name": "Kochi", "district": "Ernakulam", "state": "Kerala"},
            "weather": {
                "dataMode": "live",
                "current": {"tempC": 31.2, "condition": "Mostly clear", "rainfallMm": 0},
                "forecast": [{"date": "2026-12-14", "rainfallMm": 2.5}] * 7,
            },
            "risks": [
                {
                    "hazard": f"hazard-{index}",
                    "index": 40,
                    "levelLabel": "Moderate",
                    "coveragePct": 90,
                    "summary": "s" * 400,
                    "factors": [{"label": "x", "score": 1}] * 6,
                }
                for index in range(6)
            ],
            "alerts": [{"title": "Sample alert", "severity": "orange", "isDemo": True}] * 5,
            "dataMode": "live",
        }
        encoded = ai_service._context_json(context)
        parsed = json.loads(encoded)
        self.assertLessEqual(len(encoded), ai_service.AI_PROMPT_CONTEXT_CHARS)
        self.assertEqual(parsed["location"]["name"], "Kochi")
        self.assertIn("risks", parsed)
        self.assertNotIn("factors", encoded)
        self.assertNotIn("forecast", encoded)

    def test_ollama_native_request_disables_thinking(self):
        with patch.object(ai_service, "LLM_BASE_URL", "http://127.0.0.1:11434/v1"):
            self.assertEqual(ai_service._ollama_native_base(), "http://127.0.0.1:11434")
            body = ai_service._native_body(
                {"model": "qwen3.5:0.8b", "messages": [], "temperature": 0.2, "max_tokens": 50},
                stream=True,
            )
        self.assertIs(body["think"], False)
        self.assertTrue(body["stream"])
        self.assertEqual(body["options"]["num_ctx"], ai_service.OLLAMA_NUM_CTX)
        self.assertEqual(body["options"]["num_predict"], 50)

    def test_safe_calculator_rejects_code(self):
        self.assertIsNone(ai_service.safe_calculate("__import__('os').system('dir')"))
        self.assertIsNone(ai_service.safe_calculate("2 +"))
        self.assertEqual(ai_service.safe_calculate("10 / 4"), "2.5")

    def test_safe_calculator_handles_percentages(self):
        self.assertEqual(ai_service.safe_calculate("What is 12.5% of 240?"), "30")
        self.assertEqual(ai_service.safe_calculate("240 का 12.5% कितना है?"), "30")


class AssistantOfflineIntentTests(unittest.TestCase):
    """Regression tests for grounded, intent-aware offline answers."""

    def setUp(self):
        self.context = {
            "location": {"name": "Jaipur", "state": "Rajasthan"},
            "weather": {
                "dataMode": "demo",
                "current": {
                    "tempC": 36,
                    "condition": "Haze",
                    "humidityPct": 24,
                    "windKph": 14,
                    "rainfallMm": 0,
                },
            },
            "risks": [
                {
                    "hazard": "heatwave",
                    "hazardLabel": "Heatwave",
                    "index": 68,
                    "level": "High",
                    "coveragePct": 100,
                    "drivers": [
                        {"label": "Max temperature", "display": "39 °C", "score": 74, "available": True}
                    ],
                    "missingInputs": [],
                },
                {
                    "hazard": "flood",
                    "hazardLabel": "Flood",
                    "index": 21,
                    "level": "Low",
                    "coveragePct": 80,
                    "drivers": [],
                    "missingInputs": ["river gauge"],
                },
            ],
            "alerts": [
                {"title": "Sample heat bulletin", "severity": "moderate", "region": "Jaipur"}
            ],
            "dataMode": "demo",
        }

    def _answer(self, question: str) -> dict:
        return ai_service._offline_knowledge(question, "en", self.context)

    def _topic(self, question: str) -> str:
        return ai_service._rule_reply(question, "en", self.context)["topic"]

    def test_platform_documentation_is_retrieved_in_logical_order(self):
        passages = ai_service._atlas_documentation_passages()
        self.assertEqual([p["heading"] for p in passages], list(ai_service._ATLAS_DOC_SECTION_ORDER))
        self.assertTrue(all(p["title"] == ai_service._ATLAS_DOC_TITLE for p in passages))
        self.assertTrue(all(p["source"] for p in passages))

    def test_explain_how_atlas_works(self):
        body = self._answer("Explain how ATLAS works.")
        reply = body["reply"]
        self.assertIn("What ATLAS is and how it works", reply)
        self.assertIn("The problem it addresses", reply)
        self.assertIn("Major features", reply)
        self.assertIn("Technical architecture", reply)
        self.assertIn("Current dashboard snapshot", reply)
        self.assertIn("Jaipur", reply)
        self.assertNotIn("From bundled guidance", reply)
        self.assertEqual(self._topic("Explain how ATLAS works."), "atlas")
        self.assertTrue(all(s["title"] == ai_service._ATLAS_DOC_TITLE for s in body["sources"]))

    def test_what_problem_atlas_solves(self):
        reply = self._answer("What problem does ATLAS solve?")["reply"]
        self.assertIn("The problem it addresses", reply)
        self.assertIn("scattered", reply)
        self.assertIn("one place", reply)

    def test_explain_all_major_features(self):
        reply = self._answer("Explain all the major features.")["reply"]
        self.assertIn("Major features / modules (implemented)", reply)
        for feature in ("Weather dashboard", "Hazard risk index", "Interactive map", "Alerts", "Historical events", "SOS", "Volunteer", "Assistant"):
            self.assertIn(feature, reply)

    def test_how_disaster_risk_is_calculated(self):
        body = self._answer("How is disaster risk calculated?")
        reply = body["reply"]
        self.assertIn("How ATLAS calculates disaster risk", reply)
        self.assertIn("rule-based", reply)
        self.assertIn("0–100", reply)
        self.assertIn("coverage", reply)
        self.assertIn("Earthquakes are excluded", reply)
        self.assertIn("Heatwave: index 68/100", reply)
        self.assertIn("synthetic demonstration data", reply)
        self.assertEqual(self._topic("How is disaster risk calculated?"), "risk")

    def test_current_hazard_risk_near_jaipur(self):
        body = self._answer("What is the current hazard risk near Jaipur?")
        reply = body["reply"]
        self.assertIn("Jaipur", reply)
        self.assertIn("Heatwave: index 68/100", reply)
        self.assertIn("Flood: index 21/100", reply)
        self.assertIn("not probabilities", reply)
        self.assertEqual(self._topic("How is disaster risk calculated?"), "risk")
        self.assertNotIn("From bundled guidance", reply)

    def test_sos_feature_answer(self):
        body = self._answer("What does the SOS feature do?")
        reply = body["reply"]
        self.assertIn("IndexedDB", reply)
        self.assertIn("PENDING", reply)
        self.assertIn("SENT", reply)
        self.assertIn("112", reply)
        self.assertEqual(self._topic("What does the SOS feature do?"), "sos")
        # Dashboard statistics must not leak into an unrelated feature question.
        self.assertNotIn("index 68/100", reply)
        self.assertNotIn("36 °C", reply)

    def test_unknown_question_admits_offline_limitation(self):
        reply = self._answer("Who won the 2022 football world cup?")["reply"]
        self.assertIn("offline knowledge mode", reply.lower())
        self.assertIn("cannot generate a general answer", reply)

    def test_missing_dashboard_value_is_not_invented(self):
        context = {"location": {"name": "Jaipur"}, "weather": {"current": {}}, "risks": [], "alerts": [], "dataMode": "demo"}
        reply = ai_service._offline_knowledge("What is the weather right now?", "en", context)["reply"]
        self.assertIn("Weather data is not available", reply)


if __name__ == "__main__":
    unittest.main()
