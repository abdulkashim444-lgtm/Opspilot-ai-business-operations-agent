"""Business integrations. CRM, billing, helpdesk and email are SIMULATED. Slack is real if configured."""
import os
import time
import httpx
from . import db

DATA = {  # fictional sandbox records
    "billing": [
        {
            "id": "INV-104",
            "customer": "Acme Traders",
            "email": "accounts@acme.example",
            "amount": "USD 1,250",
            "days_overdue": 14,
        },
        {
            "id": "INV-107",
            "customer": "Blue Lotus",
            "email": "pay@bluelotus.example",
            "amount": "USD 480",
            "days_overdue": 0,
        },
    ],
    "helpdesk": [
        {
            "id": "T-88",
            "customer": "Ravi Kumar",
            "email": "ravi@client.example",
            "subject": "Charged twice",
            "body": "I see two charges for my November plan.",
        }
    ],
    "crm": [
        {
            "id": "L-31",
            "name": "Sara Lee",
            "email": "sara@northwind.example",
            "interest": "Team plan demo",
            "last_contact_days": 9,
        }
    ],
}
ACTIONS = {"send_email": "Email (SIMULATED)", "post_message": "Slack"}


class Transient(Exception):
    """Temporary failure that is safe to retry."""


def read(source):
    return DATA[source]


def status():
    real = bool(os.getenv("SLACK_WEBHOOK_URL"))
    return {
        **{k: "SIMULATED" for k in ("billing", "helpdesk", "crm", "email")},
        "slack": "LIVE" if real else "SIMULATED",
    }


async def execute(run, attempt):
    action = run["proposal"]
    if db.get("outbox", run["id"]):  # idempotency: never deliver one run twice
        return "Already delivered"
    if attempt == 1 and os.getenv("SIMULATE_FAILURES", "1") == "1":
        raise Transient(
            "Injected demo failure (SIMULATE_FAILURES=1): service temporarily unavailable"
        )
    url = os.getenv("SLACK_WEBHOOK_URL")
    # Defense in depth: demo or simulated-only runs must never call live external webhooks.
    live = (
        action["type"] == "post_message"
        and bool(url)
        and not run.get("demo")
        and not run.get("simulated_only")
    )
    if live:
        try:
            async with httpx.AsyncClient(timeout=15) as c:
                r = await c.post(
                    url, json={"text": f"{action['subject']}\n{action['body']}"}
                )
        except httpx.ConnectError as e:
            raise Transient(f"Could not connect to Slack: {type(e).__name__}")
        if r.status_code == 429 or r.status_code >= 500:
            raise Transient(f"Slack returned {r.status_code}")
        if r.status_code >= 400:
            raise RuntimeError(f"Slack rejected the message ({r.status_code})")
    db.save("outbox", {"id": run["id"], "action": action, "live": live, "t": time.time()})
    return (
        "Delivered to Slack (LIVE)"
        if live
        else "Recorded in sandbox outbox (SIMULATED, nothing was sent)"
    )
