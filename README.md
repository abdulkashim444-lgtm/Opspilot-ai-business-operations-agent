# OpsPilot — AI Business Operations Agent

**Live demo:** https://opspilot-psi-seven.vercel.app/

OpsPilot is a human-in-the-loop AI agent for business operations workflows
(invoice follow-ups, helpdesk escalations, CRM updates, Slack alerts). The
design goal is simple: **let the model investigate and propose, but never let
it execute.** The agent can only read business records and submit one
structured proposal (`propose_action`) or explicitly do nothing
(`no_action`). Every proposed action pauses at a mandatory human approval
gate, and every tool call, policy check, retry, and delivery outcome is
recorded in an audit log.

This is a portfolio / technical-demo project. The business records and email
delivery are simulated (see [Integrations](#integrations--simulation-labels));
the safety controls around the agent — allowlists, approval gate, RBAC, and
audit logging — are real, implemented in the backend, and covered by tests.

## Why this design

Giving an LLM direct write access to CRM, billing, or email systems is risky:
a hallucinated or prompt-injected instruction can send the wrong message to
the wrong person. OpsPilot treats the model as an untrusted proposer and puts
deterministic controls between it and any side effect:

1. **Propose-only agent** — the model's tool surface is `read_records`,
   `propose_action`, and `no_action`. There is no tool that sends, writes, or
   deletes anything, so the model cannot execute an action even if it tries.
2. **Recipient allowlists & policy checks** — a proposal is validated against
   per-workflow policy (allowed recipients/channels, action type) before a
   human ever sees it. A proposal addressed outside the allowlist is blocked
   and the run retries / fails safely instead of proceeding.
3. **Mandatory human approval gate** — an approved proposal is the only path
   to delivery. The decision transition is atomic: approving an
   already-decided run returns `409 Conflict`, so a double-click or replayed
   request cannot deliver twice.
4. **Role-based access control (RBAC)** — who can view, run, approve, and
   manage workflows is enforced server-side on every endpoint (see
   [Roles](#roles--demo-isolation)).
5. **Audit log** — each run records its source records, the proposal, policy
   checks, retries, the human decision, and the delivery outcome in SQLite,
   so any action can be traced back to the records and reasoning behind it.
6. **Retries with care** — failed runs can be retried by an operator, with
   retry counts tracked on the run. Slack deliveries are not auto-retried on
   read timeouts, because the webhook may already have delivered the message.

## Architecture

```text
React + Vite + Tailwind SPA (src/, built to dist/)
        │  HTTPS + Bearer HMAC-SHA256 token (/api/*)
        ▼
Python / FastAPI (app/main.py)  ── single backend source of truth
  ├── app/engine.py             ── run lifecycle, atomic decide() lock,
  │                                retries, scheduler
  ├── app/agent.py              ── tool loop (read_records, propose_action,
  │                                no_action) + policy checks
  ├── app/integrations.py       ── billing, helpdesk, CRM, email [SIMULATED],
  │                                Slack [LIVE | SIMULATED]
  └── app/db.py                 ── SQLite tables: workflows, runs, outbox

tests/test_app.py               ── end-to-end API tests with a scripted model
                                   (no API key or network needed)
```

- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS. FastAPI serves
  the built `dist/` bundle, so production is a single service.
- **Backend:** FastAPI + Uvicorn, SQLite storage, HMAC-SHA256 bearer tokens.
- **Model:** Anthropic Claude via `ANTHROPIC_API_KEY` for real proposals in
  standard roles. Demo/simulated runs work without a key.

## Integrations & simulation labels

Honest labelling is part of the product: the UI and API mark every
integration as simulated or live.

| Integration | Mode |
|---|---|
| Billing, Helpdesk, CRM | `SIMULATED` — fictional records in `app/integrations.py` |
| Email | `SIMULATED` — written to the SQLite `outbox`, nothing is sent |
| Slack | `LIVE` only if `SLACK_WEBHOOK_URL` is configured (never in `demo` mode), otherwise `SIMULATED` |

## Roles & demo isolation

| Role | Permissions |
|---|---|
| `admin` | View, run, approve, manage workflows |
| `approver` | View, approve/reject runs |
| `operator` | View, run, retry failed runs |
| `viewer` | View only |
| `demo` (`POST /api/demo-login`) | View, run, and approve **simulated** demo runs only; rate-limited per IP; blocked (`403`) from workflow mutations and from triggering `LIVE` Slack workflows |

## Run locally

Prerequisites: Python 3.10+ and Node.js 20+ (Node 22 recommended for the
current Vite version).

1. Build the frontend bundle (FastAPI serves `dist/` automatically):

   ```bash
   npm install
   npm run build
   ```

2. Install Python dependencies, set a password, and start the backend:

   ```bash
   pip install -r requirements.txt
   export ADMIN_PASSWORD="choose-a-strong-password"
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```

   Then open <http://localhost:8000>.

3. Optional environment variables (see `.env.example` for placeholders —
   never commit a real `.env`):

   | Variable | Purpose |
   |---|---|
   | `ADMIN_PASSWORD`, `APPROVER_PASSWORD`, `OPERATOR_PASSWORD`, `VIEWER_PASSWORD` | Shared password per role |
   | `ANTHROPIC_API_KEY` | Enables real Claude proposals for standard roles |
   | `SLACK_WEBHOOK_URL` | Enables `LIVE` Slack delivery (non-demo only) |
   | `SECRET_KEY` | Token signing secret |
   | `DB_PATH` | SQLite database path (default `ops.db`) |

4. Frontend development with hot reload: run
   `uvicorn app.main:app --port 8000` in one terminal and `npm run dev`
   (port `3000`) in another. `vite.config.ts` proxies `/api` and `/health`
   to `:8000`.

Other frontend commands from `package.json`: `npm run lint`
(`tsc --noEmit` type-check) and `npm run preview`.

## API endpoints

- `GET /health`
- `POST /api/login` · `POST /api/demo-login`
- `GET /api/state`
- `GET /api/workflows` · `POST /api/workflows` · `PUT /api/workflows/{wid}` · `DELETE /api/workflows/{wid}`
- `POST /api/workflows/{wid}/run`
- `GET /api/runs/{rid}` · `POST /api/runs/{rid}/decision` · `POST /api/runs/{rid}/approve` · `POST /api/runs/{rid}/reject` · `POST /api/runs/{rid}/retry`

## Tests

```bash
pip install -r requirements.txt
python -m pytest
```

The suite (`tests/test_app.py`) runs the real FastAPI app end to end with a
scripted fake model — no API key or network required. It verifies, among
other things:

- unauthenticated requests return `401` and a `viewer` cannot start a run (`403`);
- a proposal to a malicious, non-allowlisted recipient is blocked by policy,
  and the run recovers with an allowlisted proposal (retry count is tracked);
- a `viewer` cannot approve (`403`), an admin approval succeeds, and a second
  approval of the same run returns `409`;
- demo users can run and approve simulated workflows but cannot mutate
  workflows or trigger a `LIVE` Slack workflow (`403`), and demo deliveries
  stay simulated.

## Deployment

A `render.yaml` is included describing a Render web service with a `/health`
health check and the required environment variables. Note that it is
configured for a Docker runtime while no `Dockerfile` is currently committed,
so deploying as-is requires adding one (or switching the service to a native
Python/Node runtime). No live deployment URL is claimed here.

## Known limitations

- Business records (billing, helpdesk, CRM) are fictional/simulated, and
  email is never actually sent — it lands in the SQLite `outbox`. Slack via
  webhook is the only potentially live integration.
- Runs execute in a single server process (`asyncio` task set, scheduler
  loop, and in-memory rate-limit counters); there is no distributed queue or
  horizontal scaling.
- SQLite on ephemeral hosting is cleared on redeploy/restart unless a
  persistent disk is mounted at `DB_PATH`.
- Authentication uses shared per-role passwords, suited to a technical demo,
  not multi-tenant production SSO.
- Slack read timeouts are not retried automatically because the webhook may
  already have delivered the message.
- No `package-lock.json` is committed yet, so frontend installs are not
  fully reproducible (`npm install`, not `npm ci`).
