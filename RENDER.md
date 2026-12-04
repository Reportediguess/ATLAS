# Deploy ATLAS on Render

This Blueprint deploys the existing Vite frontend as a static production build served by FastAPI. It is a public demonstration only. It does not connect to emergency services, and public mode rejects account registration and server-side SOS and assistance intake. Do not enter real personal, location, contact, or emergency information.

## Blueprint settings

- Build command: `cd frontend && npm ci && npm run build && cd ../backend && pip install -r requirements.txt`
- Start command: `cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health check: `/api/health`
- Root URL: FastAPI serves the built React app at `/`; API routes remain under `/api`.

## Deploy

1. Push this project to a Git repository you control. Confirm no `.env` files, SQLite databases, or credentials are tracked before pushing.
2. In Render, create a **Blueprint** and connect the repository. Render reads `render.yaml` at the repository root.
3. Confirm the free web service settings and deploy. No third-party API key is required; weather is configured to use the synthetic demo mode and the assistant remains in offline mode unless separately configured.
4. Open the Render URL. Check `/api/health` for JSON with `status: "ok"` and `mode: "public-demo"`, then check `/` for the ATLAS interface.

## Environment variables

The Blueprint sets `ATLAS_PUBLIC_DEMO=true`, `ATLAS_LIVE_WEATHER=false`, `ATLAS_DB_PATH=/tmp/atlas.db`, and generates unique `ATLAS_SECRET_KEY` and `ATLAS_DEMO_PASSWORD` values in Render. Use the passwordless portal buttons for fictional seeded accounts; neither secret is sent to the browser. Optional assistant credentials (`ATLAS_LLM_API_KEY`, `ATLAS_LLM_MODEL`) are not needed and should be left unset for this demonstration. Never put provider keys in frontend `VITE_*` variables.

`PORT` is assigned by Render and passed to Uvicorn by the start command. Do not set a fixed port.

## SQLite persistence

`/tmp/atlas.db` is ephemeral. On Render's free plan, the service may sleep and its local filesystem can be discarded during restarts, redeployments, or instance replacement. Seeded fictional data is recreated on startup, but runtime changes do not have durable storage guarantees. A persistent disk is not included in this free Blueprint; use a supported paid disk or a managed database if durability is needed. Browser-only offline data remains in the visitor's own browser.

## Public demo limits

Public mode rejects `/api/auth/register`, `POST /api/requests`, and `POST /api/sos`. The pre-seeded sample data and read-only interface remain available. The service does not send SMS, email, calls, or dispatch requests. A browser's local SOS profile and outbox are local demonstration features only. For a real emergency, contact local emergency services directly.
