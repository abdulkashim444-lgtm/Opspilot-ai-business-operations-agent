# OpsPilot: AI business operations agent

## Run (Python 3.10+)
    pip install -r requirements.txt
    export ANTHROPIC_API_KEY=sk-ant-... ADMIN_PASSWORD=choose-a-strong-one
    uvicorn app.main:app
Open http://localhost:8000 and sign in as admin. PowerShell uses `$env:NAME="value"`.
`.env.example` lists all settings (the app reads environment variables, not the file).

## Deploy (Render)
Push to GitHub, then New > Blueprint, pick the repository and enter the variables.
A role without a password is disabled.

## Integrations
| Integration | Mode |
|---|---|
| Billing, helpdesk, CRM | SIMULATED, fictional records in `app/integrations.py` |
| Email | SIMULATED, written to a sandbox outbox, nothing is sent |
| Slack | LIVE if SLACK_WEBHOOK_URL is set, otherwise SIMULATED |

The AI itself is real (Claude API, billed).

## Roles
admin: everything. approver: view, approve. operator: view, run, retry. viewer: view.

## Demo
Sign in as admin > Execute "Overdue invoice reminder" > read the proposal > Approve > open Logs.
With SIMULATE_FAILURES=1 the first delivery attempt fails on purpose to show the retry. Set 0 to disable.

## Safety
Every action needs approval. The AI cannot execute actions. Email recipients must exist in the source records.

## Test
    pip install pytest && python -m pytest

## Limits
Run one server process. SQLite on a free host is erased on redeploy or restart; attach a disk and set
DB_PATH to keep history. Shared role accounts and a single fixed set of records suit a demo, not production.
A Slack timeout is not retried automatically, because the message may already have arrived.
