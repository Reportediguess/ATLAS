# ATLAS AI — Project Audit

**Snapshot:** commit `76e48c6` (`main`), frontend + backend, 116 tracked files  
**Audit date:** 1 December 2026  
**Scope:** technology stack, architecture, feature completeness, data provenance, defects, security/privacy, recommended sequence.  
**Constraint:** the existing interface is preserved; no redesign is proposed here.

---

## 1. Verdict

ATLAS AI is a **complete, polished demonstration** of a disaster-intelligence command centre. The frontend is coherent, the visual system is consistent, the risk engine is honest about being an uncalibrated index, and the offline SOS write path is genuinely implemented rather than mocked.

It is **not** an operational warning, dispatch or prediction system. The remaining work is mostly in four areas:

1. **Privacy hardening** — SOS health profiles and request contact data are currently over-exposed through the API.
2. **Correctness in the online volunteer flow** — static demo requests are merged with server requests and then acted on as if they were server records.
3. **Offline completeness** — IndexedDB survives, but there is no service worker, so the app shell cannot reload offline.
4. **Operational engineering** — no automated tests, no CI, no migrations, no rate limiting, no monitoring.

The core product idea is sound. The next phase should be **stabilise, protect, then integrate real feeds** — not add more screens.

---

## 2. Technology stack

| Layer | Technology | Notes |
|---|---|---|
| UI | React 18.3, Vite 6, React Router 6 | Lazy-loaded pages, provider-based state |
| Styling | Tailwind CSS 3.4, custom tokens, Inter + JetBrains Mono | Dark navy command-centre theme |
| Charts | Recharts 2.13 | Weather, risk, historical charts |
| Maps | Leaflet 1.9 + react-leaflet 4.2 | OSM/CARTO basemap, attribution present |
| Icons | lucide-react | Consistent icon language |
| Offline storage | `idb` 8 (IndexedDB) | SOS outbox, emergency profile, last location |
| Reports | jsPDF 2.5 + jspdf-autotable | PDF and CSV export |
| API | FastAPI 0.115+, Pydantic 2, Uvicorn | Mounted under `/api`; optional SPA serving |
| Persistence | Python stdlib `sqlite3` | Single-file DB, JSON text columns |
| Auth | PyJWT (HS256) + stdlib `scrypt` | 12-hour tokens, per-password salt |
| Optional live weather | Open-Meteo | Off by default; explicit `ATLAS_LIVE_WEATHER=1` |
| Optional assistant | OpenAI-compatible Chat Completions | Off by default; rule engine otherwise |
| Runtime | Node 18+ / Python 3.11+ | Tested on Node 26 / Python 3.15 |

**No external database, paid API or model key is required for the default demo.**

---

## 3. Architecture

### 3.1 Frontend composition

`App.jsx` mounts a provider tree:

```
Toast → Auth → Settings → Location → Data → Requests → SOS → Chat → UI
```

- `DataContext` owns weather, alerts and the locally-computed risk list.
- `RequestsContext` owns the assistance-request workflow.
- `SosContext` owns the IndexedDB outbox, retry loop and emergency profile.
- `ChatContext` owns conversation state and the context payload sent to the assistant.
- Pages consume contexts rather than calling the API directly (with a few exceptions in `lib/api.js` that are currently unused).

Routes are lazy-loaded behind `AppShell`; `Welcome`, `Login` and `NotFound` sit outside the authenticated shell.

### 3.2 Backend composition

```
app/main.py
  ├─ /api/auth        login, register, me
  ├─ /api/weather     synthetic by default, optional Open-Meteo
  ├─ /api/risk        transparent 0–100 composite, 6 hazards
  ├─ /api/alerts      demo bulletins only
  ├─ /api/disasters   curated historical sample
  ├─ /api/volunteers  directory + haversine distance
  ├─ /api/requests    create/list/update workflow
  ├─ /api/sos         idempotent create, list, acknowledge
  └─ /api/ai          rule engine, optional LLM
```

`lifespan` runs `init_db()`, which creates and idempotently seeds `atlas.db`. A built `frontend/dist` is served at `/` when present.

### 3.3 Data flow and duplicated sources

There are **two implementations of the risk engine** (`frontend/src/lib/risk.js`, `backend/app/services/risk_service.py`) and **two copies of several datasets** (locations, hazards, disasters, alerts, volunteers, requests). This is deliberate for offline-first behaviour, but it creates drift risk.

Notably, the frontend currently **does not call**:

- `/api/risk` — it computes risk locally from the weather bundle.
- `/api/disasters` — it uses `data/disasters.js`.
- `/api/volunteers` — it uses `data/volunteers.js`.
- `/api/sos` GET / acknowledge — it reads only IndexedDB.
- `/api/health` — connection state is inferred from `/api/weather`.

The endpoints work; they are simply not on the critical path. This is acceptable for a demo but should be consolidated before any multi-user deployment.

---

## 4. Feature status

### 4.1 Working and verified

These were exercised in the earlier smoke test / browser pass:

- Health, login, registration, session restore.
- Weather endpoint in demo mode, with `isSynthetic` metadata.
- Risk endpoint returning six hazards, `isProbability:false`, factor coverage.
- Alerts endpoint returning labelled demo bulletins.
- Assistant in English and Hindi, with the engine labelled **rule-based**.
- Volunteer request workflow: accept → en route → on scene → completed.
- SOS online: `received` then UI `SENT TO SERVER`.
- SOS offline: `PENDING — OFFLINE`, retry, then sent after reconnection.
- SOS idempotency: duplicate POST with the same `client_id` returns the existing record.
- Reports: PDF (~53 KB) and CSV (~2.8 KB) downloads.
- Location switch (Mumbai → Kochi) and settings persistence.
- Production build passes; no console errors in the tested paths.

### 4.2 Working by inspection

- Dashboard, Forecasts, WeatherMap, Risk, Historical, EventReplay, Alerts, Volunteers, Assistant, Reports, Settings pages render from contexts and static demo data.
- Location search across 36 curated Indian locations.
- Map layers, risk zones, volunteer markers, event markers, legends.
- Emergency profile stored in IndexedDB; 112 dialler link.
- PDF/CSV provenance blocks and disclaimers.
- Reduced motion, high contrast, timestamp visibility, language switch.
- Backend role checks for requests/SOS; scrypt password hashing; JWT expiry handling.
- Optional Open-Meteo and optional LLM paths exist and are labelled.

### 4.3 Partially implemented

| Area | Current state | Gap |
|---|---|---|
| Live weather | Adapter exists, off by default | Needs provider agreement, caching, attribution review, error budget |
| Official alerts | Demo bulletins only | No CAP/IMD/NDMA feed, no dedupe, no polygon authority |
| Historical data | Curated sample with sources | Figures not independently re-verified; replay weather is reconstructed |
| SOS acknowledgement | Backend endpoint exists | No responder UI calls `ackSos`, so `ACKNOWLEDGED` is unreachable in the app |
| Volunteer verification | `verification` field seeded | Self-registration as `volunteer` creates no verified profile |
| Notifications | Preference toggles persist | No browser notification permission or delivery channel (correctly disclosed) |
| Units | Metric only | Imperial explicitly not implemented |
| Admin | Role sees wider request list | No dedicated operations console |
| Multi-device SOS | Backend stores records | Frontend SOS history is device-local only |
| Offline shell | IndexedDB queue survives | No service worker / manifest, so a reload offline cannot load the app |

### 4.4 Deliberately not implemented (and correctly disclosed)

- Official warning authority or emergency dispatch.
- Earthquake prediction from weather.
- Generative AI by default.
- Real-time volunteer tracking (city centroids only).
- Push/SMS/email/phone notifications.
- Calibrated probabilities.

---

## 5. Data provenance

| Surface | Default source | Label in UI | Can it be live? |
|---|---|---|---|
| Weather | Deterministic synthetic generator | `SYNTHETIC` / `DEMO` | Yes, Open-Meteo opt-in |
| Forecast | Synthetic forecast steps | Labelled synthetic | Yes, with provider |
| Risk | Rule-based index from weather | Uncalibrated index, not probability | Inputs can grow; engine stays rule-based |
| Alerts | Fictional sample bulletins | `isDemo`, "not IMD" | No official feed connected |
| Historical | Curated public-record sample | Per-event sources + caveats | No |
| Event replay | Reconstructed weather | "Reconstruction" | No |
| Assistant | Deterministic rule engine | Engine label + fallback | Optional LLM, labelled |
| SOS | Device + backend record | `PENDING` / `SENT` / `ACKNOWLEDGED` | Backend record only; no dispatch |
| Volunteers | Seeded fictional profiles | `isDemo` | No |
| Requests | Seeded + locally created | `isDemo` where applicable | Backend-persisted in server mode |

The provenance discipline is one of the strongest parts of the project. Preserve it in every future change.

---

## 6. Defects and risks

Severity reflects impact on correctness, privacy or operational trust.

### B1 — High — Demo requests break volunteer actions when the backend is online

**Where:** `frontend/src/context/RequestsContext.jsx` (merge at lines 52–55, server PATCH at 146–158), `frontend/src/data/requests.js` (ids `req-2041`, `req-2040`, `req-2038`, `req-2035`, `req-2030`, `req-2024`), `backend/app/seed.py` (server ids `req-srv-3101`, `req-srv-3102`).

**What happens:** `requests` is always `mergeRequests(DEMO_REQUESTS, local.created, serverRequests)`, even when `source === 'server'`. `patchRequest` sends every id that does not start with `req-local-` to `PATCH /api/requests/{id}`. The static demo ids do not exist on the server, so accepting, declining or completing a demo request while online returns `404 Request not found`.

**Secondary effect:** the demo request `req-2041` and the seeded server request `req-srv-3101` describe the same fictional flood scenario, so an online volunteer sees two near-identical open requests.

**Fix:** when `source === 'server'`, merge `local.created` + `serverRequests` only; keep `DEMO_REQUESTS` for offline mode. Alternatively route records with `isDemo`/known demo ids to the local-update path. Add a regression test for both modes.

### B2 — High — SOS health profiles are readable by any volunteer

**Where:** `backend/app/routers/sos.py` lines 161–176; `backend/app/serializers.py` lines 67–88.

**What happens:** `GET /api/sos` for a volunteer returns every record with `status='received'`, including `profileSnapshot` (blood group, allergies, conditions, medications, emergency contact name/phone), exact `location`, `contactPhone` and `contactName`. Any volunteer account — including a self-registered one — can read all pending SOS profiles.

**Why it matters:** this is sensitive health and contact data. It contradicts the project's own privacy commitments even in a demonstration.

**Fix:** introduce viewer-aware serializers. Owner and admin may receive the full record. A responding volunteer should receive only the fields needed for the task, only after assignment/acknowledgement, and only when `consentLocation`/contact consent allows it. Never include `profileSnapshot` in list responses. Add authorization tests.

### B3 — High/Medium — Request contact details are exposed without consent gating

**Where:** `backend/app/serializers.py` lines 35–64; `backend/app/routers/requests.py` lines 63–82.

**What happens:** every volunteer listing includes `requesterEmail` and `contactPhone` for all open requests. The `contactConsent` flag is returned but not enforced. A requester who did not consent to contact sharing still has their phone/email returned.

**Fix:** mask or omit `contactPhone`/`requesterEmail` unless `contactConsent` is true and the viewer is the assigned volunteer or an admin. Consider a separate contact-release step after acceptance.

### B4 — Medium — The AI chat endpoint is unauthenticated and unthrottled

**Where:** `backend/app/routers/ai.py` lines 21–28.

**What happens:** `POST /api/ai/chat` has no auth dependency. In rule-engine mode this is cheap; with `ATLAS_LLM_API_KEY` configured it becomes an open proxy to a paid model. Login and SOS are also unthrottled.

**Fix:** require authentication for chat (or apply a strict anonymous quota), add per-IP/per-user rate limiting, cap context size and token budget, and log usage. Add rate limits to `/auth/login` and `/sos`.

### B5 — Medium — There is no offline app shell

**Where:** `frontend/` — no service worker, no web manifest, `public/` contains only the logo.

**What happens:** the SOS outbox is durable in IndexedDB, but if the user reloads while offline the React app cannot load at all. This weakens the "offline-first" claim.

**Fix:** add a small service worker (or `vite-plugin-pwa`) that precaches the app shell and static assets, serves an offline fallback, and **never** caches POSTs or sensitive API responses. Test cold reload offline.

### B6 — Medium — SOS retries are unbounded

**Where:** `frontend/src/context/SosContext.jsx` lines 81, 166–172.

**What happens:** `failed` records are included in every flush, and the flush runs every 45 seconds. A permanent 4xx rejection (validation, auth, policy) will retry forever with no backoff or cap.

**Fix:** retry only network errors and 5xx; classify 4xx as permanent; cap attempts; add exponential backoff and a visible "needs attention" state.

### B7 — Medium — `ACKNOWLEDGED` cannot be reached from the UI

**Where:** `frontend/src/lib/api.js` lines 95–96 define `listSos`/`ackSos`; no page calls them. `SosContext` only sets `acknowledged` if a POST response already has that status.

**What happens:** the backend can acknowledge an SOS, and the data model supports it, but there is no responder screen or action. The acknowledged KPI will remain zero in normal use.

**Fix:** either add a minimal responder acknowledgement action to the volunteer request/SOS view (using `api.ackSos`), or remove the unattainable state from the UI. If added, keep the existing rule: show `ACKNOWLEDGED` only after the backend confirms, and label it as a demonstration acknowledgement, not a real responder.

### B8 — Medium — Volunteer self-registration bypasses verification

**Where:** `backend/app/routers/auth.py` lines 55–85; `frontend/src/context/RequestsContext.jsx` lines 64, 70.

**What happens:** anyone can register with `role: "volunteer"`. No volunteer profile is created, but `require_volunteer` accepts the role, so the account can acknowledge SOS records and update requests. The frontend silently substitutes `vol-priya` when `user.volunteerId` is missing, which also misattributes completed work.

**Fix:** make volunteer registration request-only (pending verification), or create a pending profile and gate volunteer actions on `verification === 'verified'`. Remove the `vol-priya` fallback and require a real `volunteerId`.

### B9 — Medium — Unknown `/api/*` paths return SPA HTML

**Where:** `backend/app/main.py` lines 97–112.

**What happens:** the catch-all `GET /{full_path:path}` is registered after the API routers. A mistyped GET under `/api/...` falls through to the SPA handler and returns `index.html` with a 200, so clients see a JSON parse fallback instead of a proper 404.

**Fix:** register a JSON 404 handler for `/api/{path:path}` before the SPA catch-all, or exclude `/api` in the SPA handler.

### B10 — Low — Duplicate data sources can drift

The frontend uses static copies of disasters, volunteers and requests while the backend exposes parallel endpoints. Today they agree well enough for a demo; over time they will diverge. Decide on one source of truth per dataset, or add a shared fixture generator.

### B11 — Low — Request-creation race can silently use local mode

`RequestsContext.createRequest` checks `source === 'server'`. If the user submits before the initial `load()` resolves, the request is persisted locally even though the backend is reachable. Gate on `token` plus a resolved connection state, or await a reload before falling back.

### B12 — Low — Stale sessions look fully authenticated offline

`AuthContext` keeps a saved user/token when the backend is unreachable, but does not mark the session as unverified. Sensitive actions then fail with 401s. Add a visible `sessionUnverified` state and require re-authentication for sensitive actions.

### B13 — Low — Demo-grade security defaults

- `ATLAS_SECRET_KEY` defaults to `atlas-dev-only-change-me`.
- The demo password is committed in `data/demo.js` and `config.py`.
- JWTs live in `localStorage`, so XSS would expose them.
- No token refresh, revocation list or account lockout.

Acceptable for a local demo; must be changed before any shared deployment. Move tokens to httpOnly cookies or short-lived access tokens with refresh and CSRF protection.

### B14 — Low — Dead connectivity event

`SosContext` dispatches `atlas:connectivity` (line 62) but nothing listens. Harmless, but remove it or wire it to a real listener.

### B15 — Low — Admin has no dedicated console

`admin` sees all requests through the API, but the UI is the same volunteer/community shell. A real operations role needs triage, assignment and audit views.

### B16 — Low — No automated tests, CI or migrations

No test files were found. Schema changes rely on `CREATE TABLE IF NOT EXISTS`; there is no migration path. Add pytest for backend rules/auth/serializers, Vitest/RTL for critical contexts, Playwright for the SOS/request flows, and a CI workflow. Introduce versioned migrations before the schema grows.

### B17 — Low — Request update authorization is permissive

Any volunteer can update any request and assign any volunteer id; the backend does not verify that the volunteer exists or is verified. Add ownership/assignment checks and validate the volunteer id against the directory.

### B18 — Low — No pagination or list limits

`/requests`, `/volunteers` and `/sos` return full result sets. Add limit/offset and sensible maxima before real data volumes.

---

## 7. Security and privacy review

| Control | State | Recommendation |
|---|---|---|
| Password hashing | scrypt, per-password salt | Good; keep parameters current |
| JWT | HS256, 12h TTL | Add refresh/rotation; consider httpOnly cookies |
| Secret management | Env var, weak default | Require a non-default secret outside demo |
| Authorization | Role checks on requests/SOS | Add field-level redaction (B2/B3) and assignment checks |
| Input validation | Pydantic limits on most fields | Add explicit enums for SOS severity/hazard |
| Rate limiting | None | Add for auth, chat, SOS |
| CORS | Local dev origins | Restrict per deployment |
| Sensitive data at rest | Plain SQLite | Encrypt or minimise profile snapshots; retention policy |
| Audit logging | None | Log SOS acknowledgement and admin actions |
| Offline data | IndexedDB, local only | Add a clear "delete all local data" path (exists in Settings) and retention guidance |
| Demo labelling | Strong throughout | Preserve |

---

## 8. Recommended implementation sequence

**Phase 0 — Safety and correctness (do first, no visual changes)**
1. B1: separate online and offline request collections; fix demo-id PATCH routing.
2. B2/B3: viewer-aware SOS and request serializers, consent gating, redaction tests.
3. B4: authenticate and rate-limit chat/auth/SOS.
4. B9: JSON 404 for unknown API routes.
5. Add backend regression tests for these paths.

**Phase 1 — Offline and responder completeness**
6. B5: service worker / PWA shell with offline fallback.
7. B6: retry classification, cap and backoff.
8. B7: responder acknowledgement UI using the existing endpoint, or remove the unattainable state.
9. B8: volunteer verification gate; remove the `vol-priya` fallback.
10. B12: unverified-session indicator.

**Phase 2 — Real data, behind flags**
11. Weather: operationalise the Open-Meteo adapter (caching, attribution, failure budgets) while keeping synthetic fallback labelled.
12. Alerts: add a CAP/IMD/NDMA ingestion adapter with provenance, dedupe and authority metadata; never synthesise an official warning.
13. Risk: add river-gauge, soil-moisture and terrain inputs where licensed; keep the index rule-based and uncalibrated until validated.
14. Historical: verify and version the curated dataset; keep replay weather labelled as reconstruction.

**Phase 3 — Engineering and operations**
15. B16: pytest + Vitest/Playwright + CI; versioned DB migrations.
16. B13: production secrets, token strategy, HTTPS, backups.
17. B15/B17/B18: admin console, stricter assignment rules, pagination.
18. Monitoring: structured logs, health checks, error tracking, usage budgets.

**Do not skip Phase 0.** The online volunteer flow currently has a reproducible 404, and the SOS list exposes health data. Those are more important than new dashboards.

---

## 9. Verification plan for the fixes

- Backend: pytest for auth, request permissions, SOS idempotency, SOS redaction, risk invariants (`isProbability:false`), unknown-route 404.
- Frontend: Vitest/RTL for `RequestsContext` merge logic (online vs offline), `SosContext` retry classification, `SettingsContext`, and `risk.js` coverage.
- E2E: Playwright for login → SOS offline → reconnect → sent; volunteer accept → complete; report export; language switch.
- Manual: cold reload offline with the service worker; confirm no sensitive fields in volunteer API responses; confirm demo labels remain visible.

---

## 10. Decisions needed

1. Should online mode show **only server requests** (recommended), or keep static demo requests alongside server data?
2. Should SOS acknowledgements be a **volunteer UI action** in the demo, or should the acknowledged state be removed until a real responder integration exists?
3. Is the next milestone **privacy/offline hardening**, or **live weather/alerts integration**?
