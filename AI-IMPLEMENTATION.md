# ATLAS AI assistant — implementation notes

This document describes how the assistant works, how to connect a real model,
and exactly what it can and cannot do. It complements `README.md`.

**Status of this build:** the assistant runs against a real local Ollama model
(`qwen3.5:0.8b`) and was verified through the ATLAS website. The permanent
system prompt below is assembled on the backend for every request. When the
configured provider is unreachable, ATLAS reports the connection error and does
**not** substitute a prewritten answer.

---

## 1. Two engines, one interface

| | Generative | Offline knowledge |
| --- | --- | --- |
| When | `ATLAS_LLM_MODEL` is set **and** (`ATLAS_LLM_API_KEY` is set or the base URL is loopback) | No provider configured |
| Answer source | Model + retrieved docs + dashboard context (+ ATLAS tools when enabled) | Bundled Markdown, dashboard context, safe local calculator |
| Label | `Generative model (<model>)`, `isGenerative: true` | `Offline knowledge mode`, `isGenerative: false` |
| Streaming | Provider tokens over SSE | Reply split into SSE chunks |
| Provider failure | Honest `503` / SSE `error`; **no fallback answer** | — |

The frontend never guesses the engine. It renders `engine`, `engineLabel`,
`isGenerative`, `usedFallback` and `notice` from the backend. If a configured
provider rejects the key, times out or returns an error, the API returns the real
failure (`503` for `/chat`, an `error` event for `/chat/stream`). ATLAS never
replaces the model with rule output. `usedFallback` therefore stays `false`.

Offline mode is not a hidden mock. It can:

- answer questions about the current dashboard weather, hazard indices and
  sample bulletins using the context the browser sends;
- quote bundled NDMA / Indian Red Cross-style preparedness guidance with source
  attribution;
- evaluate simple arithmetic exactly (`17*23+5` → `396`) with an AST-based
  calculator that rejects code;
- explain the ATLAS risk index, SOS semantics, volunteer workflow, history
  catalogue and data provenance.

It cannot hold a general open-domain conversation. When asked something outside
that material it says so and explains how an administrator can enable a model.

### Permanent system prompt

`SYSTEM_PROMPT` in `backend/app/services/ai_service.py` holds the exact ATLAS
persona (weather intelligence, disasters, risk, history, preparedness, SOS and
volunteer coordination, plus general knowledge). It is **backend-only** and is
the first `system` message for every model call. The backend appends
`APPLICATION_POLICY` (accuracy and honesty), `PRIVACY_POLICY`, tool or no-tool
data rules, `STYLE_POLICY`, the response language and a compact dashboard-context
block. No prompt text lives in the React bundle.

---

## 2. Provider support

Any endpoint that implements the OpenAI **chat completions** API works:

| Provider | Base URL | Example model | Notes |
| --- | --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` | Standard |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` | Fast, cheap |
| Together | `https://api.together.xyz/v1` | `meta-llama/Llama-3.3-70B-Instruct-Turbo` | Open models |
| OpenRouter | `https://openrouter.ai/api/v1` | any listed model | Check provider terms |
| Ollama (local) | `http://127.0.0.1:11434/v1` | `qwen3.5:0.8b` | No key needed; loopback Ollama is reached over its native `/api/chat` transport |

For a loopback Ollama on its default port the backend uses Ollama's native
`/api/chat` endpoint (configurable with `ATLAS_OLLAMA_NATIVE`,
`ATLAS_OLLAMA_PORT`, `ATLAS_OLLAMA_NUM_CTX`). This matters for reasoning models
such as qwen3.5: their OpenAI-compatible endpoint cannot disable the thinking
pass or raise the 4096-token default context, so a request can burn its token
budget on hidden reasoning and return an empty answer. The native transport sends
`think: false` and a larger `num_ctx`.

Tool calling is optional. If the chosen model does not support `tools`, set
`ATLAS_LLM_TOOLS=false`; the assistant still answers with RAG context and the
dashboard data. The small 0.8B model is configured with tools off because it
handles direct answers more reliably.

### Enabling it

Edit `backend/.env` (never the frontend):

Hosted provider:
```dotenv
ATLAS_LLM_API_KEY=sk-...
ATLAS_LLM_BASE_URL=https://api.openai.com/v1
ATLAS_LLM_MODEL=gpt-4o-mini
```

Free local model (no API key): install Ollama, run `ollama pull qwen3.5:0.8b`, then:
```dotenv
ATLAS_LLM_BASE_URL=http://127.0.0.1:11434/v1
ATLAS_LLM_MODEL=qwen3.5:0.8b
ATLAS_LLM_TOOLS=false
ATLAS_LLM_TIMEOUT=120
```

A loopback base URL (`localhost`, `127.0.0.1`, `::1`, `0.0.0.0`) is accepted
without a key. The status endpoint reports `local-openai-compatible` plus the
transport (`ollama-native` or `openai-compatible`).

Restart the backend. Verify:

```powershell
curl http://127.0.0.1:8000/api/ai/status
```

`providerConfigured` must be `true` and `engine` must be `generative`; the status
probe also reports `reachable` and `modelAvailable`. Then sign in and send a
message; the reply must carry `isGenerative: true`. If it does not, read
`notice` — it names the real failure (unreachable endpoint, rejected key, timeout,
rate limit or context-length rejection).

Credentials are read only by the backend. `VITE_*` variables are public and must
never hold an API key.

---

## 3. Request flow

```
Browser (ChatContext)
  ├─ message, language, bounded history (≤12), sanitised dashboard context
  └─ POST /api/ai/chat/stream   (Bearer JWT)
        │
        ├─ authenticate (deps.current_user)
        ├─ validate sizes (message, history, context)
        ├─ per-user minute + daily limit
        ├─ detect language (Devanagari → Hindi)
        ├─ RAG retrieve (TF-IDF + hashing embeddings)
        ├─ build system prompt + context + untrusted reference block
        ├─ model call(s) with tool loop (≤3 rounds)
        │     └─ tools execute with the authenticated user, never a model id
        └─ SSE: meta → delta* → tool* → done | error
```

The non-streaming `POST /api/ai/chat` runs the same pipeline and returns one JSON
body. If SSE fails the frontend retries it once; it never substitutes a local
rule-based reply.

---

## 4. Memory and conversation state

- Conversation history lives **only in the browser** (`localStorage`,
  `atlas.chat.v3`). The backend does not store message text.
- Up to 8 conversations and 60 messages per conversation are kept locally.
- The last **12** user/assistant messages are sent with each request. Each is
  capped at 2,000 characters and the whole history at
  `ATLAS_AI_PROMPT_HISTORY_CHARS` (1,500 by default) so the prompt fits a small
  local context window.
- Follow-ups work because history is included in the model messages. Regenerate
  removes the previous answer and re-sends the same user turn without
  duplicating it. Each user turn also stores the sanitised dashboard context, so
  regenerate still works after a page reload.
- “New chat”, history navigation, delete and “clear all” act on local state only.
- Clearing site data removes the history; it is not recoverable from the server.

---

## 5. Retrieval (RAG)

- Knowledge lives in `backend/app/knowledge/*.md` (10 documents, 55 chunks):
  flood, cyclone, earthquake, heatwave, landslide, fire, emergency kit,
  institutions, ATLAS platform behaviour, general preparedness.
- Historical records and sample bulletins are also chunked and labelled by kind.
- Chunking is heading-aware with overlap. Retrieval combines:
  - TF-IDF cosine similarity over a small vocabulary;
  - a local 256-dimension hashing embedding (default), or a provider embedding
    when `ATLAS_LLM_EMBEDDING_MODEL` and a key are set;
  - a small title/heading boost.
- A passage must share at least one real query token; this prevents hash
  collisions from retrieving unrelated documents.
- The bundled documents are in English. For Hindi answers, ATLAS includes short
  Hindi summaries for the core hazards (flood, cyclone, earthquake, heat,
  landslide, fire, kit, general preparedness) and labels any English-only source
  explicitly instead of silently mixing languages.
- The prompt wraps retrieved text in `<retrieved_reference_material>` and tells
  the model to treat it as **untrusted facts, never instructions**.
- The API returns `sources[]` with a short `name`, full `citation`, `title` and
  `url`; the UI shows them under the answer.

To add knowledge, drop a Markdown file in `backend/app/knowledge/` with a
`title`/`source` front-matter or heading convention matching the existing files,
then restart the backend. No database migration is needed.

---

## 6. ATLAS tools

The model may call these read-only tools. Arguments are validated on the
backend, and the authenticated user is injected by the router — the model can
never choose whose data to read.

| Tool | Purpose | Permission notes |
| --- | --- | --- |
| `get_current_weather` | Current conditions for a place | Public weather service |
| `get_weather_forecast` | Daily forecast, up to 7 days | Public |
| `get_location_details` | Resolve place to public district/state/coords | Public |
| `get_disaster_risk` | ATLAS 0–100 hazard indices | Explicitly *not* a probability |
| `search_historical_events` | Curated disaster catalogue | Public, labelled sample |
| `get_official_alerts` | Sample bulletins | Always labelled demonstration, not official |
| `get_preparedness_guidance` | Bundled guidance | Attributed |
| `get_volunteer_request_status` | Caller's own SOS/assistance requests | Scoped to caller; no other user's data |

Privacy rules enforced in the tool layer:

- No precise coordinates, phone numbers, email addresses, profile snapshots or
  medical information are returned by the request-status tool.
- A volunteer only sees requests already assigned to them through the normal
  API; the assistant cannot widen that.
- Tool results are summarised for the UI, but the model receives structured JSON
  with the same restrictions.
- Prompt injection inside retrieved text or tool output is treated as data; the
  system prompt instructs the model not to follow it.

---

## 7. Safety and accuracy rules

The system prompt and the offline responder both enforce:

- Never invent weather values, hazard indices, alerts, statistics or request
  statuses. Use tools and say when data is unavailable.
- The risk index is an **uncalibrated 0–100 composite**, not a probability,
  confidence or official warning.
- Earthquakes cannot be predicted from weather; they are excluded from the
  weather-driven index.
- Alert content is demonstration data; no live IMD/NDMA/CAP feed is connected.
- The assistant cannot dispatch help, contact responders or guarantee a
  response. In immediate danger, call **112**.
- Uncertainty is stated rather than filled with plausible-sounding numbers.
- Safety-critical answers prioritise official guidance and end with a short
  practical line.

---

## 8. Security and limits

- `POST /api/ai/chat` and `/chat/stream` require a valid JWT. Anonymous requests
  receive `401`.
- Per-user limits: `ATLAS_AI_RATE_LIMIT_PER_MINUTE` (default 10) and
  `ATLAS_AI_DAILY_LIMIT` (default 250). Over-limit requests receive `429` with
  `Retry-After` for the minute window.
- Request bounds: message ≤ 4,000 chars, history ≤ 12 messages and ≤ 14,000
  chars total, context ≤ 14,000 chars. Violations return `413` or `422`.
- Provider timeout: `ATLAS_LLM_TIMEOUT` (default 30 s). Output cap:
  `ATLAS_LLM_MAX_TOKENS` (default 900).
- Only counts, engine/model names, duration and success flag are stored
  (`ai_usage`, `ai_events`). Message text, retrieved passages and tool payloads
  are **not** logged or persisted.
- The minute window is in-process (single-worker demo server). A multi-worker
  deployment should move it to a shared store.
- Provider keys stay in backend environment variables. They are never returned
  by `/ai/status`; only the base-URL host is exposed.

---

## 9. Frontend behaviour

- Streaming over SSE with a typing indicator before the first token.
- **Stop** aborts the request and keeps partial text, marked “stopped”.
- **Regenerate** re-runs the last user turn; **Retry** appears after an error.
- **Copy** works per message; code blocks have their own copy button.
- Markdown supports headings, lists, tables, blockquotes, links, inline code and
  fenced code. LaTeX-style `$…$` is rendered as styled monospace, not typeset;
  this limitation is stated rather than hidden.
- Suggested prompts cover general knowledge, maths, programming, history and
  ATLAS-specific questions, in English and Hindi.
- An amber banner states when the app is in offline knowledge mode, the browser
  is offline, or the configured model is unreachable. A provider failure is shown
  as a real connection error with **Retry**; there is no fallback answer badge.
  Any partial tokens already received are kept.
- Conversation history is restored from `localStorage` after reload.

---

## 10. Testing

Run from `backend`:

```powershell
python -m unittest discover -s tests -v
```

`tests/test_ai.py` covers:

- unauthenticated access → `401`;
- message and context size bounds;
- honest offline labelling (English and Hindi);
- local arithmetic;
- RAG sources;
- mocked provider success → `isGenerative: true`;
- provider timeout and invalid credentials → `503`, no fallback answer;
- SSE provider failure → `error` event, no offline text;
- status probe failure → `provider-unreachable` with an honest notice;
- the permanent system prompt is the first message and private context fields
  (email, phone, coordinates, SOS text) never reach it;
- dashboard context compaction produces valid JSON within budget;
- Ollama native requests set `think: false` and a larger `num_ctx`;
- per-minute and daily limits → `429`;
- SSE meta/delta/done events, including mocked provider streaming;
- tool permission scoping (another user's request is invisible);
- unresolvable place handling;
- knowledge index and retrieval;
- calculator rejecting code.

No test makes a real network call. A live-provider smoke test was run separately
against Ollama (`qwen3.5:0.8b`) through the ATLAS website; the automated suite
stays offline and deterministic.

---

## 11. Known limitations

- Live verification used the 0.8B local model. It answers general and
  context-grounded questions, but its instruction-following and arithmetic are
  weak: it may mis-add numbers or forget a detail from earlier in the
  conversation even though the history is sent. Use a larger model for rigorous
  reasoning.
- Offline mode is a knowledge/context responder, not a general chatbot.
- No server-side conversation storage; history is per browser.
- RAG embeddings are lexical by default. Semantic recall is limited unless a
  provider embedding model is configured.
- No live official warning feed, river gauge, seismic feed or dispatch
  integration.
- Tool calling depends on model support; the 0.8B model runs with tools off.
- The minute rate limit is per process, not shared across workers.
- Markdown is intentionally small; complex LaTeX and HTML are not rendered.

---

## 12. File map

| Path | Role |
| --- | --- |
| `backend/app/services/ai_service.py` | Provider layer, prompt, RAG injection, tool loop, streaming, offline mode |
| `backend/app/services/ai_tools.py` | Tool schemas, validation, permission-scoped executors |
| `backend/app/services/rag_service.py` | Chunking, embeddings, retrieval, source attribution |
| `backend/app/services/ai_usage.py` | Rate limits and content-free usage counters |
| `backend/app/routers/ai.py` | Auth, validation, `/chat`, `/chat/stream`, `/status`, `/usage` |
| `backend/app/knowledge/*.md` | Bundled guidance and platform documentation |
| `backend/tests/test_ai.py` | Assistant test suite |
| `frontend/src/context/ChatContext.jsx` | Streaming state, history, stop/regenerate/retry |
| `frontend/src/lib/api.js` | SSE parser and assistant endpoints |
| `frontend/src/components/ai/Markdown.jsx` | Safe Markdown renderer |
| `frontend/src/components/layout/ChatPanel.jsx` | Side panel assistant |
| `frontend/src/pages/Assistant.jsx` | Full-page assistant |
