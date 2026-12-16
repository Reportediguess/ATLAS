# Deploy ATLAS on Render

This Blueprint deploys the existing Vite frontend as a static production build served by FastAPI. It is a public demonstration only. It does not connect to emergency services. Do not enter real personal, location, contact, or emergency information.

## Blueprint settings

`render.yaml` at the repository root defines one free Web Service:

- Build command: `cd frontend && npm ci && npm run build && cd ../backend && pip install -r requirements.txt`
- Start command: `cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health check: `/api/health`
- Root URL: FastAPI serves the built React app at `/`; API routes remain under `/api`.

Keeping the frontend and API on the same origin is deliberate: the frontend's
default API base is `/api`, so no `VITE_API_URL` is needed.

## Deploy

1. Push this project to a Git repository you control. Confirm no `.env` files, SQLite databases, or credentials are tracked before pushing.
2. In Render, create a **Blueprint** and connect the repository. Render reads `render.yaml` at the repository root.
3. Confirm the free web service settings and deploy. No third-party API key is required; weather is configured to use the synthetic demo mode and the assistant remains in offline mode unless separately configured.
4. Open the Render URL. Check `/api/health` for HTTP 200 JSON with `status: "ok"` and `service: "atlas-ai-backend"`, then check `/` for the ATLAS interface.

## Backend status contract

The frontend treats the backend as **online** only when `GET /api/health`
returns HTTP 200 with `status: "ok"`. It does not require a `healthy` field and
it does not infer connectivity from `/api/weather`.

Three independent indicators are shown:

| Indicator | Values | Source |
| --- | --- | --- |
| Backend | `ONLINE` / `OFFLINE` / `RECONNECTING` | `/api/health`, polled every 30 s |
| Weather provider | `LIVE PROVIDER` / `SYNTHETIC DEMO` / `UNAVAILABLE` | `/api/weather` response metadata |
| AI provider | `LLM CONNECTED` / `OFFLINE KNOWLEDGE` / `MODEL UNAVAILABLE` | `/api/ai/status` |

A backend can be `ONLINE` while the weather provider and the LLM are both
unavailable. That is the expected state for the free public demo.

## Split deployment (static frontend + separate API)

If you deploy the frontend as a **Render Static Site** instead of letting
FastAPI serve it, `/api` resolves to the static host. Set the backend origin at
**build** time:

```text
VITE_API_URL=https://<backend-service>.onrender.com/api
```

A bare origin (`https://<backend-service>.onrender.com`) is normalised to append
`/api`. Rebuild after changing it; Vite inlines `VITE_*` variables at build time.
If it is missing, the dashboard correctly reports `Backend offline` even though
the backend's own `/api/health` is healthy, because the browser is not calling
that backend.

## Environment variables

The Blueprint sets `ATLAS_LIVE_WEATHER=false`, `ATLAS_DB_PATH=/tmp/atlas.db`, and generates unique `ATLAS_SECRET_KEY` and `ATLAS_DEMO_PASSWORD` values in Render. Use the passwordless portal buttons for fictional seeded accounts; neither secret is sent to the browser. Optional assistant credentials (`ATLAS_LLM_API_KEY`, `ATLAS_LLM_MODEL`) are not needed and should be left unset for this demonstration. Never put provider keys in frontend `VITE_*` variables.

`PORT` is assigned by Render and passed to Uvicorn by the start command. Do not set a fixed port.

## SQLite persistence

`/tmp/atlas.db` is ephemeral. On Render's free plan, the service may sleep and its local filesystem can be discarded during restarts, redeployments, or instance replacement. Seeded fictional data is recreated on startup, but runtime changes do not have durable storage guarantees. A persistent disk is not included in this free Blueprint; use a supported paid disk or a managed database if durability is needed. Browser-only offline data remains in the visitor's own browser.

## Public demo limits

This deployment uses the seeded fictional accounts and sample data. It does not
send SMS, email, calls, or dispatch requests. A browser's local SOS profile and
outbox are local demonstration features only. For a real emergency, contact
local emergency services directly.

The free service sleeps when idle, so the first request after a period of
inactivity may take a few seconds. The frontend shows `RECONNECTING` while the
health check is retried.
