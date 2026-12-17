# OpsPilot — AI Business Operations Agent

OpsPilot connects an AI agent to business records (CRM, billing, helpdesk), restricts the model to read-only inspection plus a single structured proposal (`propose_action` or `no_action`), enforces recipient allowlists, pauses at a mandatory human approval gate, and records every tool call, policy check, retry, and delivery outcome in SQLite.

## Architecture

```text
React + Vite + Tailwind SPA (dist/)
        │  HTTPS + Bearer HMAC-SHA256 Token (/api/*)
        ▼
Python / FastAPI (app/main.py)  ── Single backend source of truth
  ├── app/engine.py             ── Run lifecycle, atomic decide() lock, retries, scheduler
  ├── app/agent.py              ── Tool loop (read_records, propose_action, no_action) + policy
  ├── app/integrations.py       ── Billing, Helpdesk, CRM, Email [SIMULATED], Slack [LIVE|SIM]
  └── app/db.py                 ── SQLite tables: workflows, runs, outbox
```

## Run Locally (Python 3.10+ & Node.js 20+)

1. Build the frontend bundle (FastAPI serves `dist/` automatically):
   ```bash
   npm install
   npm run build
   ```
2. Install Python dependencies and start FastAPI:
   ```bash
   pip install -r requirements.txt
   export ADMIN_PASSWORD="choose-a-strong-password"
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
   - To run with real Claude proposals for standard roles, also set `ANTHROPIC_API_KEY`.
   - For development with Vite hot/proxied UI: run `uvicorn app.main:app --port 8000` in one terminal and `npm run dev` on port `3000` in another (`vite.config.ts` proxies `/api` and `/health` to `:8000`).

## Integrations & Simulation Labels

| Integration | Mode |
|---|---|
| Billing, Helpdesk, CRM | `SIMULATED` — fictional records in `app/integrations.py` |
| Email | `SIMULATED` — written to SQLite `outbox`, nothing is sent |
| Slack | `LIVE` if `SLACK_WEBHOOK_URL` is configured (never in `demo` mode), otherwise `SIMULATED` |

## Roles & Demo Isolation

- `admin`: view, run, approve, manage workflows
- `approver`: view, approve/reject runs
- `operator`: view, run, retry failed runs
- `viewer`: view-only
- `demo` (`POST /api/demo-login`): view, run, and approve **simulated** demo runs only; rate-limited per IP; blocked (`403`) from workflow mutations and `LIVE` Slack webhooks.

## API Endpoints

- `GET /health`
- `POST /api/login` / `POST /api/demo-login`
- `GET /api/state`
- `GET /api/workflows`, `POST /api/workflows`, `PUT /api/workflows/{wid}`, `DELETE /api/workflows/{wid}`
- `POST /api/workflows/{wid}/run`
- `GET /api/runs/{rid}`, `POST /api/runs/{rid}/decision`, `POST /api/runs/{rid}/approve`, `POST /api/runs/{rid}/reject`, `POST /api/runs/{rid}/retry`

## Test

```bash
python -m pytest
```

## Known Limits

- Runs in a single server process (`asyncio` task set `JOBS`, scheduler loop, and in-memory rate-limit counters).
- SQLite on ephemeral free hosting is cleared on redeploy/restart unless a persistent disk is mounted at `DB_PATH`.
- Slack read timeouts are not retried automatically because the webhook may already have delivered the message.
- Shared role passwords and fixed sandbox records are suited to technical demos, not multi-tenant production SSO.
