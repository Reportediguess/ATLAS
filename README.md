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
| Weather | Synthetic by default, clearly labelled. Optional Open-Meteo mode is off unless configured. |
| Risk | Rule-based 0–100 composite index, **never a probability**. Missing inputs reduce coverage and are shown. |
| Earthquakes | Excluded from weather-driven risk. Explained in the interface. |
| Alerts | Fictional sample bulletins, marked `isDemo`, separate from individual SOS requests. |
| History | Small curated public-record sample with per-event source attribution and caveats. |
| Assistant | Deterministic rule engine by default; a generative model is used only when configured, and fallbacks are labelled. |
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
- Offline-first write to **IndexedDB** before any delivery attempt.
- Original device timestamp preserved; status starts as `PENDING — OFFLINE` when needed.
- Client-generated UUID used as an idempotency key (`client_id`); the backend
  returns the existing record on retry instead of duplicating it.
- `SENT` appears only after backend receipt; `ACKNOWLEDGED` only after a backend
  acknowledgement.
- Deliberate `tel:112` dialler action.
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
- Context-grounded chat in **English and Hindi**.
- Engine disclosure: rule-based vs generative, with visible fallback labelling.
- Suggested prompts, conversation history in local storage, copy-to-clipboard.
- Does not send precise coordinates to the assistant.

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

### 5.4 One-command start (Windows)

```powershell
cd C:\ATLAS
powershell -ExecutionPolicy Bypass -File .\start-atlas.ps1
```

This opens the backend and frontend in separate terminals and prints the URLs.
Use `-Install` to install dependencies first.

---

## 6. Configuration

Copy `backend/.env.example` to `backend/.env`. The defaults are deliberately
conservative.

| Variable | Default | Effect |
| --- | --- | --- |
| `ATLAS_SECRET_KEY` | dev placeholder | JWT signing key. **Change for shared use.** |
| `ATLAS_DB_PATH` | `./atlas.db` | SQLite file location. |
| `ATLAS_DEMO_PASSWORD` | `AtlasDemo#2026` | Password for the three seeded accounts. |
| `ATLAS_LIVE_WEATHER` | `false` | `true` tries Open-Meteo, then falls back with a label. |
| `ATLAS_LLM_API_KEY` | empty | Enables the optional generative assistant. |
| `ATLAS_LLM_MODEL` | empty | Model name for the OpenAI-compatible endpoint. |
| `ATLAS_CORS_ORIGINS` | local origins | Allowed browser origins. |
| `ATLAS_FRONTEND_DIST` | `../frontend/dist` | Built SPA directory. |

To point the frontend at a remote API, set `VITE_API_URL` at build/dev time
(e.g. `VITE_API_URL=https://api.example.com/api`).

---

## 7. Project structure

```
C:\ATLAS
├─ frontend/
│  ├─ src/
│  │  ├─ components/        UI primitives, charts, maps, layout
│  │  ├─ context/           Auth, Data, Requests, SOS, Chat, Settings, Location, UI, Toast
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
│  │  ├─ services/          weather provider, risk engine, assistant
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

## 9. SOS delivery semantics

1. The request is written to IndexedDB with a client-generated UUID and the
   original timestamp.
2. If offline (or in a local-only session), it stays `PENDING — OFFLINE`.
3. Retries reuse the same `client_id`. The backend has a `UNIQUE (client_id)`
   constraint and returns the existing record, so retries cannot duplicate.
4. `SENT` is shown only after the backend responds with a record.
5. `ACKNOWLEDGED` is shown only after `POST /api/sos/{id}/acknowledge`.
6. The app states plainly that **no emergency service is contacted** by this
   demonstration, and offers a separate `tel:112` action.

---

## 10. API reference

All endpoints are under `/api`.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | — | Service, data mode and AI engine status. |
| POST | `/auth/login` | — | Email + password → JWT and user. |
| POST | `/auth/register` | — | Create a community or volunteer account. |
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
| GET | `/sos` | Bearer | SOS records visible to the role. |
| POST | `/sos/{id}/acknowledge` | Volunteer/Admin | Acknowledge an SOS record. |
| POST | `/ai/chat` | Optional | Context-grounded assistant response. |
| GET | `/ai/status` | — | Discloses the active assistant engine. |

Role authorization is enforced server-side: only volunteers/admins can accept
or change response status, only the requester or an admin can cancel, and only
volunteers/admins can acknowledge an SOS.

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
- [ ] Create an SOS with the backend online; confirm `SENT`/`ACKNOWLEDGED` only after responses.
- [ ] Create an SOS offline; confirm `PENDING — OFFLINE` and retry after reconnecting.
- [ ] Toggle volunteer location sharing and use “Stop all location sharing”.
- [ ] Export a PDF and at least one CSV; check the embedded date/location/provenance.
- [ ] Ask the assistant a flood-risk question in English and Hindi.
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
- The generative assistant is optional and may be wrong; every response carries
  a disclaimer.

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
