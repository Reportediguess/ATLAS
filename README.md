# ATLAS AI

**Advanced Technology for Life-saving Assistance & Safety**

> *Intelligence Before Disaster. Preparedness Before Impact.*

ATLAS AI is a polished, responsive disaster-intelligence demonstration app: a
React/Vite command centre for weather, hazard risk, historical context,
warnings, emergency SOS and a volunteer network, backed by a FastAPI + SQLite
API.

It is built to be **honest about what it is**. Demo data is labelled on every
screen, risk values are presented as uncalibrated indices rather than
probabilities, the assistant discloses whether it is rule-based or generative,
and the SOS module only shows delivery after a real backend acknowledgement.

---

## 1. What this is — and what it is not

**This is:** a reference-quality demonstration of how a disaster-intelligence
interface can separate observations, forecasts, estimates and simulated data;
preserve provenance; explain limitations; and avoid inventing certainty.

**This is not:** an official warning service, a live IMD/NDMA/CWC feed, an
emergency dispatch system, an earthquake predictor, or a replacement for 112
and local authorities.

### Honesty commitments

| Area | What the app does |
| --- | --- |
| Weather | Live Open-Meteo model output by default (not station observations), with a clearly labelled synthetic fallback on failure. |
| Risk | Rule-based 0–100 composite index, **never a probability**. Missing inputs reduce coverage and are shown. |
| Earthquakes | Excluded from weather-driven risk. Explained in the interface. |
| Alerts | Fictional sample bulletins, marked `isDemo`, separate from individual SOS requests. |
| History | Small curated public-record sample with per-event source attribution and caveats. |
| Assistant | Offline knowledge mode by default; a generative model is used only when configured, and provider failures are labelled. |
| SOS | IndexedDB-first, original timestamp preserved, retries are idempotent, SENT only after backend confirmation. |
| Maps | OpenStreetMap/CARTO basemap with visible attribution. Volunteer positions are city centroids, not tracking. |
| Reports | Every PDF/CSV carries date, location, data class, sources and limitations. |

---

## 2. Features

### Command centre
- Dark navy “mission control” design, electric blue/cyan accents and a red SOS path.
- Responsive layout for desktop, tablet and mobile with a collapsible sidebar,
  mobile nav, sticky top bar and collapsible AI panel.
- Location search across 36 curated Indian locations.
- Live clock, connection state and a persistent demonstration banner.

### Weather
- Current conditions, next 48 hourly steps and a 7-day outlook.
- Units: **°C, km/h, hPa, mm**.
- Visibly separate observations, forecasts and synthetic/demo values.
- Trend charts, wind compass, data-age indicator and provider attribution.

### Maps
- Leaflet + OpenStreetMap (CARTO dark basemap) with attribution.
- Layer control for weather, hazard risk, historical events and warning polygons.
- Risk zones, event markers and volunteer markers with legends.

### Hazard risk
- Transparent indices for **flood, cyclone, thunderstorm, heatwave, landslide and wildfire**.
- Each hazard exposes every factor: raw value, unit, score, weight, source,
  availability and contribution.
- Missing inputs are listed; coverage is renormalised rather than imputed.
- No earthquake assessment: it cannot be predicted from weather.

### Historical events & replay
- Curated disaster database with dates, impacts, verification notes and sources.
- Frequency, state, type and impact charts.
- **ATLAS Historical Event Replay** with reconstructed weather explicitly labelled
  as reconstruction, plus source attribution.

### Alerts
- Public warning bulletins with severity, areas, validity window and instructions.
- Clear separation between a **public warning** and an **individual SOS/request**.
- Filters, detail view and notification menu.

### Emergency SOS
- Prominent red **Emergency SOS** action on the dashboard, in the sidebar and in
  fast actions.
- Categories: Flood, Earthquake, Fire, Cyclone, Landslide, Heatwave, Medical,
  General and Other.
- Confirmation review before saving; optional location and contact details.
- Offline-first write to **IndexedDB** before any delivery attempt.
- Original device timestamp preserved; status starts as `PENDING_OFFLINE` when needed.
- Client-generated UUID used as an idempotency key (`client_id`); the backend
  returns the existing record on retry instead of duplicating it.
- `SENT_TO_SERVER` appears only after backend receipt; `ACKNOWLEDGED` only after a
  backend acknowledgement.
- Bundled **offline guides** for flood, earthquake, fire, cyclone, landslide,
  heatwave and general emergencies (before / during / after).
- Deliberate `tel:112` dialler action and a one-tap call to a saved emergency
  contact.
- Emergency profile (blood group, allergies, medicines, contact) stored locally.
- Clear explanation that remote notification is not connected in the demo.

### Volunteer network
- Two portals: community member and volunteer (backend role checks in production mode).
- Directory, filters, transparent distance/skill ranking, and a network map.
- Assistance requests with a full local timeline.
- Volunteer desk: accept/decline, `en_route`, `on_scene`, `completed`.
- Separate consent for sharing an approximate area with volunteers; can be stopped.

### Reports
- Assemble a briefing from selected sections.
- **PDF** export via jsPDF + autotable, with provenance and limitations.
- **CSV** export per dataset with explicit column names and classification.
- Print-friendly view.

### Assistant
- General-purpose chat in **English and Hindi**: science, maths, history,
  geography, programming, everyday questions and ATLAS-specific data.
- Two clearly separated engines:
  - **Generative** — an OpenAI-compatible model configured on the backend, with
    retrieval, the dashboard context, streaming (SSE) and optional read-only
    ATLAS tools. This build is verified against local Ollama `qwen3.5:0.8b`.
  - **Offline knowledge** — used only when no model is configured. Answers come
    from bundled preparedness guidance, the dashboard context and a safe local
    calculator, and are labelled *not a language model*.
- The permanent ATLAS persona prompt lives on the backend and is the first system
  message for every model call. Conversation memory (last 12 messages), new chat,
  history, clear, stop, regenerate, retry, copy, Markdown/code/tables and
  suggested prompts.
- Source attribution for retrieved guidance and visible tool usage. No precise
  coordinates, contact details or private SOS text are sent to the model.
- If a configured model is unreachable, ATLAS reports the real connection error
  and does **not** substitute a prewritten answer.
- See [`AI-IMPLEMENTATION.md`](AI-IMPLEMENTATION.md) for architecture, provider
  setup and the online/offline contract.

### Settings & accessibility
- Language, timestamps, notifications, reduced motion and high contrast.
- Privacy controls: device location, volunteer sharing, stop-all-sharing.
- Offline data diagnostics and deletion.
- WCAG-aware contrast, visible focus rings, status labels that do not rely on colour alone.

---

## 3. Demo accounts

The backend seeds three accounts. All use the password below (override with
`ATLAS_DEMO_PASSWORD`).

| Role | Email | Password |
| --- | --- | --- |
| Community member | `demo.user@atlas.ai` | `AtlasDemo#2026` |
| Volunteer | `demo.volunteer@atlas.ai` | `AtlasDemo#2026` |
| Administrator | `demo.admin@atlas.ai` | `AtlasDemo#2026` |

If the backend is unreachable, the login screen can start a **local-only
demonstration session** for these accounts. That session is explicitly flagged:
SOS delivery, server-backed requests and backend AI are disabled, and the UI
never claims otherwise.

---

## 4. Requirements

- **Node.js 18+** (tested with Node 26) and npm
- **Python 3.11+** (tested with Python 3.15)
- A modern browser with IndexedDB (Chrome, Edge, Firefox, Safari)

No external database or paid API key is required for the default demo.

---

## 5. Install and run

### 5.1 Backend

```powershell
cd C:\ATLAS\backend
python -m pip install -r requirements.txt
Copy-Item .env.example .env        # optional; defaults are safe
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- API root: `http://127.0.0.1:8000/api`
- Interactive docs: `http://127.0.0.1:8000/docs`
- Health: `http://127.0.0.1:8000/api/health`

The SQLite database (`backend/atlas.db`) is created and seeded on first start.
Delete it to reset all server-side demonstration records.

### 5.2 Frontend (development)

```powershell
cd C:\ATLAS\frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. Vite proxies `/api` to `127.0.0.1:8000`.

### 5.3 Production-style single server

```powershell
cd C:\ATLAS\frontend
npm run build

cd C:\ATLAS\backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

If `frontend/dist/index.html` exists, the backend serves the built SPA at
`http://127.0.0.1:8000/` alongside the API.

### 5.4 One-command start and stop (Windows)

```powershell
cd C:\ATLAS
.\start-atlas.ps1          # or double-click start-atlas.cmd
```

`start-atlas.ps1` launches the backend and frontend as background processes,
writes PID files and logs under `.atlas\`, waits for both to respond, then opens
the browser. Options: `-Install` (install dependencies), `-NoBrowser`, and
`-Reload` (uvicorn auto-reload).

Stop everything with:

```powershell
.\stop-atlas.ps1           # or double-click stop-atlas.cmd
```

`stop-atlas.ps1 -Force` also terminates a listener on port 8000 or 5173 that was
started manually rather than by the script.

---

## 6. Configuration

Copy `backend/.env.example` to `backend/.env`. The defaults are deliberately
conservative.

| Variable | Default | Effect |
| --- | --- | --- |
| `ATLAS_SECRET_KEY` | dev placeholder | JWT signing key. **Change for shared use.** |
| `ATLAS_DB_PATH` | `./atlas.db` | SQLite file location. |
| `ATLAS_DEMO_PASSWORD` | `AtlasDemo#2026` | Password for the three seeded accounts. |
| `ATLAS_LIVE_WEATHER` | `true` | Use Open-Meteo; falls back to a clearly labelled synthetic bundle on failure. |
| `ATLAS_WEATHER_CACHE_SECONDS` | `600` | In-process weather cache TTL. Manual refresh bypasses it. |
| `ATLAS_GEOCODE_CACHE_SECONDS` | `86400` | In-process geocoding cache TTL. |
| `ATLAS_OPEN_METEO_GEOCODING_BASE` | Open-Meteo geocoding | Place-search endpoint used by `/api/geocode`. |
| `ATLAS_LLM_API_KEY` | empty | Provider key (backend only). Optional for a local model — see below. |
| `ATLAS_LLM_MODEL` | empty | Model name for the OpenAI-compatible endpoint. |
| `ATLAS_LLM_BASE_URL` | `https://api.openai.com/v1` | Any OpenAI-compatible base URL. |
| `ATLAS_LLM_TIMEOUT` | `30` | Provider timeout in seconds. |
| `ATLAS_LLM_MAX_TOKENS` | `900` | Answer token cap. |
| `ATLAS_LLM_STREAM` | `true` | Stream tokens over SSE. |
| `ATLAS_LLM_TOOLS` | `true` | Allow read-only ATLAS tools. Set `false` for small models. |
| `ATLAS_OLLAMA_NATIVE` | `true` | Use Ollama's native `/api/chat` for a loopback Ollama on the default port. |
| `ATLAS_OLLAMA_PORT` | `11434` | Port that triggers the native Ollama transport. |
| `ATLAS_OLLAMA_NUM_CTX` | `8192` | Context window requested from Ollama. |
| `ATLAS_AI_PROMPT_CONTEXT_CHARS` | `3200` | Compact dashboard context placed in the prompt. |
| `ATLAS_AI_PROMPT_HISTORY_CHARS` | `1500` | Total conversation-history characters in the prompt. |
| `ATLAS_AI_PROMPT_REFERENCE_CHARS` | `1100` | Retrieved reference text placed in the prompt. |
| `ATLAS_AI_RATE_LIMIT_PER_MINUTE` | `10` | Per-user minute limit. |
| `ATLAS_AI_DAILY_LIMIT` | `250` | Per-user daily limit. |
| `ATLAS_AI_MAX_MESSAGE_CHARS` | `4000` | Maximum question length. |
| `ATLAS_CORS_ORIGINS` | local origins | Allowed browser origins. |
| `ATLAS_FRONTEND_DIST` | `../frontend/dist` | Built SPA directory. |

To point the frontend at a remote API, set `VITE_API_URL` at build/dev time
(e.g. `VITE_API_URL=https://api.example.com/api`). A bare origin such as
`https://api.example.com` is normalised to `https://api.example.com/api`.

**Split deployment warning.** If the frontend is a separate static host (for
example a Render Static Site) and `VITE_API_URL` is not set at **build** time,
the browser requests `/api` from the static host. That returns the SPA or a 404,
not the FastAPI backend. The UI now reports backend status from `/api/health`,
so it will show `Backend offline` and `Weather unavailable` even though the real
backend is healthy. Rebuild with the backend URL or serve the SPA from FastAPI
(the single-service setup above).

**Free local model (no API key).** The assistant can run a local
OpenAI-compatible server. Install [Ollama](https://ollama.com), pull a model
(`ollama pull qwen3.5:0.8b`), then set only:

```
ATLAS_LLM_BASE_URL=http://127.0.0.1:11434/v1
ATLAS_LLM_MODEL=qwen3.5:0.8b
ATLAS_LLM_TIMEOUT=120
ATLAS_LLM_TOOLS=false
```

A loopback base URL is allowed without `ATLAS_LLM_API_KEY`. Restart the backend;
`/api/ai/status` should report `engine: generative`, `provider:
local-openai-compatible`, `reachable: true`. For loopback Ollama the backend uses
the native `/api/chat` transport with `think: false`, so a reasoning model does
not spend its whole token budget on hidden thinking, and it requests an 8192
token context instead of Ollama's 4096 default. This is the fastest way to make
the assistant answer general questions on your own machine without a paid key.

### 6.1 Map tiles

The map works with no key: it uses OpenStreetMap's standard raster tiles,
lightly filtered to match the dark theme.

| Frontend variable | Default | Effect |
| --- | --- | --- |
| `VITE_MAP_PROVIDER` | `osm` (auto) | `osm` or `carto`. Defaults to `carto` when a CARTO key is set. |
| `VITE_CARTO_API_KEY` | empty | Optional CARTO Basemaps key for the dark base map. |

Copy `frontend/.env.local.example` to `frontend/.env.local` (gitignored) to
configure a key. CARTO raster tiles require a free key appended as `?key=...`
(request one at <https://carto.com/basemaps/apikey>); without it CARTO returns
an "API key required" watermark, so ATLAS falls back to OpenStreetMap.

`VITE_` values are bundled into the browser build and are therefore public.
Restrict the key to your domains in the CARTO dashboard and never put private
server credentials in a `VITE_` variable.

---

## 7. Project structure

```
C:\ATLAS
├─ frontend/
│  ├─ src/
│  │  ├─ components/        UI primitives, charts, maps, layout, ai/Markdown
│  │  ├─ context/           Auth, Data, Requests, SOS, Chat, Settings, Location, UI, Toast, Inbox
│  │  ├─ data/              Locations, weather generator, hazards, disasters, alerts, volunteers
│  │  ├─ lib/               API client, risk engine, IndexedDB, assistant, utilities
│  │  ├─ pages/             Dashboard, Map, Forecasts, Risk, Historical, Alerts, SOS, Volunteers,
│  │  │                     Reports, Settings, Assistant, Login, Welcome, NotFound
│  │  ├─ App.jsx            Router + providers
│  │  └─ main.jsx
│  ├─ dist/                 Production build (generated)
│  └─ package.json
├─ backend/
│  ├─ app/
│  │  ├─ routers/           auth, weather, risk, alerts, disasters, volunteers, requests, sos, ai
│  │  ├─ services/          weather provider, risk engine, assistant, RAG, AI tools
│  │  ├─ knowledge/         Bundled Markdown preparedness and platform docs
│  │  ├─ config.py          Environment configuration
│  │  ├─ db.py              SQLite schema and helpers
│  │  ├─ seed.py            Demo accounts, volunteers, requests
│  │  ├─ security.py        scrypt hashing + JWT
│  │  └─ main.py            FastAPI app
│  ├─ requirements.txt
│  └─ .env.example
├─ start-atlas.ps1
└─ README.md
```

---

## 8. Data provenance

| Data | Class | Source in this build |
| --- | --- | --- |
| Weather | `demo` / `live` | Deterministic synthetic generator; optional Open-Meteo when enabled. |
| Risk indices | `derived` | ATLAS rule engine (`frontend/src/lib/risk.js`, mirrored in `backend/app/services/risk_service.py`). |
| Alert bulletins | `demo` | Fictional sample catalogue (`data/alerts.js`, `backend/app/data.py`). |
| Historical events | `static` | Curated public-record sample with per-event sources. |
| Volunteers | `demo` | Fictional profiles and city centroids. |
| Assistance requests | `demo` | User-created, stored locally or in the demo backend. |
| Map basemap | third-party | © OpenStreetMap contributors, © CARTO. |

### Risk index method

For each hazard, available factors are scored 0–100 on fixed ramps, weighted,
and combined as:

```
index = Σ(score × weight) / Σ(weight of available factors)
```

Missing factors are excluded from both the numerator and the denominator, so
the index is renormalised over available inputs. Coverage is reported. The
result is **not** calibrated against outcomes and **not** a probability.

---

## 9. SOS architecture and delivery semantics

**Flow.** A prominent red **Emergency SOS** action is available in the sidebar,
on the dashboard header and inside the fast-actions panel. It opens the SOS
workspace, where the user picks a category (Flood, Earthquake, Fire, Cyclone,
Landslide, Heatwave, Medical, General, Other), writes a description, optionally
attaches a location and contact details, and reviews everything before saving.

**Storage and sync.**

1. The request is written to IndexedDB (`atlas-offline` → `sos`) with a
   client-generated UUID, the original timestamp and a local status.
2. If offline (or in a local-only session), it stays `PENDING_OFFLINE`; nothing
   leaves the device and nothing is ever shown as delivered.
3. On reconnect (`online` event, tab visibility, 15 s retry loop) queued records
   are flushed. Retries reuse the same `client_id`; the backend has a
   `UNIQUE (client_id)` constraint and returns the existing record, so retries
   cannot duplicate.
4. Transient failures (0, 408, 425, 429, 5xx) receive exponential backoff with
   jitter (≈5 s → 5 min cap). Permanent 4xx errors stop automatic retries and
   show an explanation.
5. Status advances only on a real backend response. The backend exposes a
   `deliveryStage` token for each record.

**Delivery states.**

| Stage | Meaning |
| --- | --- |
| `PENDING` / `PENDING_OFFLINE` | Stored on this device; not transmitted. |
| `SYNCING` | A delivery attempt is in progress. |
| `SENT_TO_SERVER` | The backend confirmed receipt. |
| `AVAILABLE_TO_VOLUNTEERS` | Matched verified volunteers can see it in the in-app inbox. |
| `ACCEPTED` | A verified volunteer accepted it. |
| `ACKNOWLEDGED` | The assigned volunteer acknowledged it. |
| `COMPLETED` / `CANCELLED` | Closed by the assigned volunteer/admin or the requester. |
| `DELIVERY_FAILED` | Permanent delivery error; retry or call 112. |

Operational detail states `en_route` and `on_scene` are also recorded by the
assigned volunteer. The app states plainly that **no emergency service is
contacted** by this demonstration, and offers a separate `tel:112` action.

**Privacy.** Volunteer inboxes show an approximate area only. Three independent
consents — precise location, contact details, and the emergency medical profile —
are required before the assigned responder can see each category. Revoking a
consent takes effect on the next API call, even for a volunteer who was already
assigned. The requester's SOS list is scoped to the caller; volunteers only see
their own records or records assigned to them. Every sensitive read and every
denied attempt is written to a privacy-safe audit trail (actor, action, record,
outcome and category names only — never medical text, phone numbers, emails or
coordinates). Self-registered volunteer accounts start as **pending** and
**offline**; only an administrator-approved profile can work the inbox.

---

## 10. API reference

All endpoints are under `/api`.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | — | Service, data mode and AI engine status. |
| POST | `/auth/login` | — | Email + password → JWT and user. |
| POST | `/auth/register` | — | Create a community account; volunteer registration creates a pending profile. |
| GET | `/auth/me` | Bearer | Current user. |
| GET | `/weather` | — | Weather bundle (`lat`, `lon`, `location_id`, `name`, `state`). |
| GET | `/risk` | — | Six hazard indices with factors and coverage. |
| GET | `/alerts` | — | Sample bulletins + metadata. |
| GET | `/disasters` | — | Historical sample with filters. |
| GET | `/volunteers` | — | Volunteer directory with optional distance ranking. |
| GET | `/requests` | Bearer | Role-filtered assistance requests. |
| POST | `/requests` | Bearer | Create an assistance request. |
| PATCH | `/requests/{id}` | Bearer | Volunteer status or requester cancellation, with role checks. |
| POST | `/sos` | Bearer | Idempotent SOS receipt. |
| GET | `/sos` | Bearer | SOS records visible to the caller, serialized for that viewer. |
| GET | `/sos/{id}` | Bearer | One SOS record, 403 unless the caller is the owner, admin or assigned responder. |
| POST | `/sos/{id}/consent` | Requester | Grant or revoke location, contact or medical consent independently. |
| GET | `/sos/inbox` | Verified volunteer | Matched SOS inbox (approximate area until assigned + consented). |
| POST | `/sos/{id}/accept` | Verified volunteer | Accept an unassigned request. |
| POST | `/sos/{id}/decline` | Verified volunteer | Decline and suppress re-matching. |
| POST | `/sos/{id}/acknowledge` | Verified volunteer | Acknowledge an assigned SOS. |
| POST | `/sos/{id}/status` | Assigned volunteer/Admin | `en_route`, `on_scene`, `completed` or `cancelled`. |
| POST | `/sos/{id}/cancel` | Requester/Admin | Cancel a non-completed SOS. |
| POST | `/ai/chat` | Bearer | Context-grounded assistant response (JSON). |
| POST | `/ai/chat/stream` | Bearer | Same request, streamed as SSE events. |
| GET | `/ai/status` | — | Discloses the active engine, model, knowledge and limits. |
| GET | `/ai/usage` | Bearer | Per-user request/token counters for today. |

Role authorization is enforced server-side: only verified volunteers/admins can
accept or change response status, only the requester or an admin can cancel, and
only verified volunteers/admins can acknowledge an SOS. A client-supplied
volunteer id is only accepted when it matches the caller's own approved profile;
display names always come from the database.

---

## 11. Verification checklist

Run through this after installation:

- [ ] `GET /api/health` returns `status: ok`.
- [ ] Login with each demo account (or a local-only session when the backend is down).
- [ ] Switch between all sidebar pages without console errors.
- [ ] Change location and confirm weather, risk and map update.
- [ ] Confirm demo/synthetic labels are visible on weather, risk, alerts and history.
- [ ] Open the weather map and toggle each layer.
- [ ] Filter historical events and open the replay with sources.
- [ ] Create an assistance request; view it under “My requests”.
- [ ] As the volunteer, accept it and advance `en_route → on_scene → completed`.
- [ ] Create an SOS with the backend online; confirm `SENT_TO_SERVER`/`ACKNOWLEDGED` only after responses.
- [ ] Create an SOS offline; confirm `PENDING_OFFLINE`, refresh the page, reconnect, and confirm the queued record syncs exactly once.
- [ ] Submit a Heatwave SOS and confirm it is stored as Heatwave (not General).
- [ ] Open the offline guides and check flood, earthquake, fire, cyclone, landslide, heatwave and general.
- [ ] Toggle volunteer location sharing and use “Stop all location sharing”.
- [ ] Export a PDF and at least one CSV; check the embedded date/location/provenance.
- [ ] Ask the assistant a flood-risk question in English and Hindi.
- [ ] Ask a general question (e.g. “explain photosynthesis”) and confirm the
      header says *LLM connected* and the answer is labelled *LLM · grounded*.
- [ ] Stop the Ollama server and confirm the assistant reports a real connection
      error (no prewritten fallback answer), then restart it and retry.
- [ ] Ask “what is the current wildfire risk index?” and confirm the answer uses
      the dashboard value and calls it uncalibrated, not an official warning.
- [ ] Stop a response mid-stream, then regenerate it.
- [ ] Confirm retrieved sources and any tool names are shown under the answer.
- [ ] Reload the page and confirm conversation history is restored locally.
- [ ] Resize to mobile width and check navigation, SOS access and tables.
- [ ] Enable reduced motion and high contrast in Settings.

---

## 12. Limitations and safety

- No official warning feed (IMD/NDMA/CWC/CAP) is connected.
- No emergency dispatch, SMS, push, email or phone delivery is implemented.
- No earthquake prediction. No cyclone track or landfall prediction.
- Weather is synthetic unless `ATLAS_LIVE_WEATHER=true`; even then the provider
  output is not an official warning.
- Risk indices are uncalibrated and must not be used as probabilities.
- Historical figures are compiled from public sources and may be incomplete,
  disputed or revised.
- Volunteer profiles, requests and acknowledgements are fictional demonstration
  records; no real person is contacted or tracked.
- The generative assistant may be wrong; every response carries a disclaimer.
  With no provider configured, ATLAS explicitly runs an offline knowledge mode
  and never presents it as a language-model answer. If a configured model is
  unreachable, ATLAS reports the real connection error instead of substituting
  prewritten text.
- Assistant rate limits are per user; the daily counter is persisted, the minute
  window is in-process (single-worker demo server).
- No live IMD/NDMA/CAP warning feed is connected to the assistant; alert content
  it can see is labelled demonstration data.

**In an emergency, call 112 or your local emergency number. Follow IMD, NDMA,
CWC and district administration guidance.**

---

## 13. Attribution

- Maps: © OpenStreetMap contributors, © CARTO.
- Weather (optional): Open-Meteo, CC BY 4.0.
- Icons: Lucide.
- Charts: Recharts.
- Fonts: Inter and JetBrains Mono via Fontsource (self-hosted).
- Historical context: compiled from public NDMA, IMD, CWC, state SDMA and USGS records.

Built as a demonstration project. Not affiliated with IMD, NDMA, CWC or any
government agency.
