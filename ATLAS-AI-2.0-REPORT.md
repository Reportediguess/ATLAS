# ATLAS AI 2.0 - Implementation Report (in-progress)

## Scope completed in this pass

- Inspected existing uncommitted AI 2.0 work (not restarted). Preserved prior connectivity/AuthContext hardening and existing Ollama/offline knowledge paths.
- Confirmed the real WebLLM registry (`@mlc-ai/web-llm@0.2.89` prebuiltAppConfig) and kept the selected browser model:
  - primary: `Qwen2.5-1.5B-Instruct-q4f16_1-MLC`
  - fallback: `Qwen2.5-1.5B-Instruct-q4f32_1-MLC`
  - rationale: small q4 (~1 GB), 4k context, `low_resource_required`, multilingual (English/Hindi), actual WebLLM prebuilt (Ollama GGUF weights are not reused).
- Browser engine (already present, verified/wired): `frontend/src/lib/webllm.js` + `frontend/src/lib/webllm.worker.js` (module worker, WebGPU check, progress callback, streaming, abort, friendly errors, fallback-to-q4f32).
- Prompt/context builder (present): `frontend/src/lib/webllmPrompt.js` fetches `/api/ai/prompt` (public) with local fallback; builds bounded system+history+user prompt (context-size/history trimming).
- Chat routing (present): `frontend/src/context/ChatContext.jsx` routes backend-provider (Ollama, reachable+model available) -> `/api/ai/chat` SSE; else browser WebLLM (WebGPU) with authenticated `/api/ai/knowledge/retrieve` grounding; else offline knowledge. Browser failures with no generated tokens fall back to offline knowledge with an honest notice; partial tokens are not overwritten. Local Ollama path preserved.
- Secure retrieval/prompt endpoints (present): `POST /api/ai/knowledge/retrieve` (auth, bounded k/query, kinds knowledge|history|alert only) and `GET /api/ai/prompt` (public policies) in `backend/app/routers/ai.py`; `browser_system_prompt()` in `backend/app/services/ai_service.py`. SOS/medical/contact/volunteer-private data not exposed.
- Status/UI wiring completed in this pass:
  - `frontend/src/lib/assistantStatus.js` maps backend/browser states to explicit labels.
  - `frontend/src/components/ai/BrowserModelNotice.jsx` shows MODEL NOT LOADED / WEBGPU CHECKING / MODEL DOWNLOADING / MODEL READY / MODEL UNAVAILABLE with load/retry and download progress; never conflates backend health with model readiness.
  - `frontend/src/components/layout/ChatPanel.jsx` and `frontend/src/pages/Assistant.jsx` show distinct states, per-response provider/model label, notices, and honest backend/browser/offline banners.
  - `frontend/src/components/layout/ConnectionIndicator.jsx`, `frontend/src/pages/Dashboard.jsx`, `frontend/src/pages/Settings.jsx`, `frontend/src/context/DataContext.jsx` kept backend health/weather/AI status independent; now surface browser-model-aware status.
- Docs: `PUBLIC-AI-SETUP.md` created.

## Files changed / added (AI 2.0 relevant)

- Backend: `backend/app/routers/ai.py`, `backend/app/services/ai_service.py`, `backend/tests/test_ai.py`
- Frontend: `frontend/src/context/ChatContext.jsx`, `frontend/src/context/DataContext.jsx`, `frontend/src/lib/api.js`, `frontend/src/lib/webllm.js`, `frontend/src/lib/webllm.worker.js`, `frontend/src/lib/webllmPrompt.js`, `frontend/src/lib/assistantStatus.js`, `frontend/src/lib/useBrowserModel.js`, `frontend/src/components/ai/BrowserModelNotice.jsx`, `frontend/src/components/layout/ChatPanel.jsx`, `frontend/src/components/layout/ConnectionIndicator.jsx`, `frontend/src/pages/Assistant.jsx`, `frontend/src/pages/Dashboard.jsx`, `frontend/src/pages/Settings.jsx`, `frontend/package.json`, `frontend/package-lock.json`
- Docs: `PUBLIC-AI-SETUP.md`, `ATLAS-AI-2.0-REPORT.md` (this file)

## Tests / verification run

- Backend: `cd backend; python -m unittest tests.test_ai -v` → **PASS (35 tests)**.
- Frontend production build: `cd frontend; npm.cmd run build` → **PASS** (vite build succeeds; existing chunk-size warnings only).
- Static verification: confirmed routing keeps backend-configured provider precedence (Ollama/local) and only uses browser WebLLM when no backend provider configured/public mode; offline knowledge fallback retained; retrieval endpoint auth/kind restrictions present.

## Real-browser/runtime checks (honest status)

- WebGPU capability was previously confirmed on this machine (AMD RDNA-3) and a worker WebGPU-adapter probe worked.
- **Not fully executed in this pass:** an end-to-end live browser chat run that downloads the ~1 GB WebLLM model and generates a real answer (model files were not downloaded in-session), and the required manual prompt matrix (general, math, programming, Hindi, follow-up, ATLAS weather/risk) against the running browser WebLLM.
- **Not executed:** public deployed Render/Vercel URL verification (`/api/health`, `/api/ai/status`, WebGPU/model states, real generation, console). No Render URL was provided; public model availability must NOT be claimed until it generates on the deployed site.

## Remaining limitations / next manual steps

1. Run the frontend dev server and verify **local Ollama mode** end-to-end (backend configured, model `qwen3.5:0.8b` reachable) — confirm streaming answer + provider/model label.
2. Run a real **browser WebLLM** session (disable/avoid backend provider path or use public-mode config): confirm WebGPU check → model download progress → MODEL READY → real generated answer; test stop/regenerate/follow-up/history.
3. Run **offline knowledge mode** (force model unavailable / no WebGPU) and confirm honest fallback notice (no fake AI).
4. Execute required prompt matrix: science, math, history/geography, programming, Hindi, follow-up, and ATLAS weather/disaster/risk questions; confirm grounded context retrieval.
5. Deploy and verify on the real public URL (Render/Vercel): `/api/health` = ok, `/api/ai/status` shows no backend provider, browser shows WebGPU/model states, and a real answer is generated on-device. Only then claim public availability.
6. Note: the installed WebLLM registry does not ship a `Qwen3.5-0.8B` WebLLM prebuilt id; the closest compatible small multilingual prebuilt is Qwen2.5-1.5B-Instruct q4 (selected). If a Qwen3.5-0.8B WebLLM artifact becomes available, swap `MODEL_ID`/`FALLBACK_MODEL_ID` in `frontend/src/lib/webllm.js` after verifying the registry id.
