# PUBLIC AI SETUP (ATLAS AI 2.0)

This document describes the public-site AI mode added for ATLAS. It is intentionally honest: the public site does **not** call a visitor’s localhost, does **not** host a large LLM on the Render backend, and does **not** expose any AI API key to the browser.

## Architecture

- **Backend (Render, FastAPI)**: source of truth for `/api/health` (`status: "ok"`). Also serves:
  - `GET /api/ai/status` – reports whether a *backend* generative provider is configured/reachable (local Ollama in dev). Public demo mode reports no configured provider.
  - `GET /api/ai/prompt` – returns the **public** ATLAS system prompt/policies only (no secrets, no private data). Used by the browser model.
  - `POST /api/ai/knowledge/retrieve` (auth required) – returns relevant **public-safe** knowledge chunks (kinds `knowledge|history|alert` only), with source attribution. Enforces auth and never returns SOS/medical/contact/volunteer-private data. The browser model uses this for grounded ATLAS answers.
  - `POST /api/ai/chat` (auth required, SSE) – backend-provider streaming path (used when a backend provider like Ollama is configured).
- **Frontend (static, Vercel/Render static)**: routes each question:
  1. **Backend provider configured & reachable** (local dev: Ollama `qwen3.5:0.8b` at `http://127.0.0.1:11434`) → stream via `/api/ai/chat`. Localhost is only used by the *backend* on the developer machine; the browser never calls localhost directly.
  2. **No backend provider configured (public mode) + WebGPU available** → run a small generative model **in the browser** via WebLLM/WebGPU (no API key, no server GPU).
  3. **Otherwise** → **offline knowledge mode** (bundled guidance + dashboard context + local calculator). Clearly labelled, never presented as a language-model answer.

## Selected browser model

- **Primary:** `Qwen2.5-1.5B-Instruct-q4f16_1-MLC` (MLC/WebLLM prebuilt id, from the installed `@mlc-ai/web-llm@0.2.89` registry; not an assumed Ollama GGUF).
- **Fallback:** `Qwen2.5-1.5B-Instruct-q4f32_1-MLC` (used if the f16 shader variant fails).
- **Why:** small (~1 GB q4), `low_resource_required`, 4096 context window, multilingual (English + Hindi) instruction-tuned Qwen family; compatible with the WebLLM prebuilt registry actually shipped in the app. The Ollama `qwen3.5:0.8b` weights are **not** reused in the browser (different runtime/format).
- **Runtime:** `@mlc-ai/web-llm` in a **module Web Worker** (`webllm.worker.js`) using `WebWorkerMLCEngineHandler`. Inference runs on the user’s GPU via WebGPU.

## Browser / device requirements

- A WebGPU-capable browser (recent Chrome/Edge recommended) with WebGPU enabled.
- A GPU with enough memory for a ~1 GB quantized model (the selected q4f16/q4f32 1.5B model). Low-memory/older devices may fail to compile or load — the UI reports `MODEL UNAVAILABLE` and falls back to offline knowledge.
- First load needs network access to fetch model artifacts; after that the browser cache (Cache Storage/IndexedDB as used by WebLLM) serves them.

## First-download / caching behavior

- The model is **not** downloaded until needed. The UI shows `MODEL NOT LOADED` with an explicit “Load browser model now” action; the model also loads automatically on the first question in public/browser mode.
- During download the UI shows `MODEL DOWNLOADING` with percent/text progress. Files are cached by the browser; later visits reuse the cache (no re-download unless cache is cleared/model changes).
- States shown distinctly: `BACKEND ONLINE` (health), `WEBGPU CHECKING`, `MODEL DOWNLOADING`, `MODEL READY`, `GENERATING RESPONSE`, `MODEL UNAVAILABLE`. Backend health never implies the model is ready. A failed generation is shown as an error (no fake success).

## Privacy / security

- No API key in frontend. No visitor request is routed to a developer laptop.
- Retrieval endpoint requires authentication and only returns public-safe indexed chunks (`knowledge`, `history`, `alert`); SOS/medical/contact/volunteer-private data is excluded.
- Browser model receives only the user message + bounded recent history + dashboard context + retrieved public chunks. Context/history are truncated to fit the small context window.

## Limitations

- Browser AI quality/speed depends on the user’s device and GPU; it is smaller than a server LLM.
- Very first answer may be slow while the model downloads/compiles.
- WebGPU may be unavailable on some browsers/devices; offline knowledge mode remains available with an honest notice.
- The browser model cannot call backend tools; it answers from the provided context/retrieved chunks. Backend/Ollama mode retains tool-capable server chat.
- Public deployed-site generation must be verified on the real Render/Vercel URL (cannot be claimed from local checks alone).
