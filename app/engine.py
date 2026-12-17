"""Run lifecycle: running -> awaiting_approval -> executing -> completed / rejected / failed."""
import asyncio
import time
import uuid
from . import agent, db, integrations

JOBS = set()
ACTIVE = ("running", "awaiting_approval", "executing")


def spawn(coro):
    job = asyncio.create_task(coro)
    JOBS.add(job)
    job.add_done_callback(JOBS.discard)


def fail(run, error):
    run.update(status="failed", finished=time.time())
    db.log(run, str(error), "error")


def start(wf, actor, demo=False):
    run = db.save(
        "runs",
        {
            "id": uuid.uuid4().hex[:10],
            "workflow_id": wf["id"],
            "workflow": wf["name"],
            "source": wf["source"],
            "action": wf["action"],
            "status": "running",
            "started": time.time(),
            "finished": None,
            "started_by": actor,
            "demo": bool(demo),
            "simulated_only": bool(demo),
            "ai_mode": None,
            "proposal": None,
            "reasoning": "",
            "source_records": [],
            "tool_calls": [],
            "policy_checks": [],
            "retries": 0,
            "retry_history": [],
            "approved_by": None,
            "logs": [],
        },
    )
    db.log(run, f"Started by {actor}")
    spawn(think(run, wf))
    return run


async def think(run, wf):
    try:
        run["proposal"], run["reasoning"] = await agent.propose(run, wf)
        if run["proposal"]:
            run["status"] = "awaiting_approval"
            db.log(run, "Proposal ready; waiting for human approval")
        else:
            run.update(status="completed", finished=time.time())
            db.log(run, "AI decided no action is needed")
    except Exception as e:
        fail(run, e)


def decide(run, approve, user):
    # No await between check and write, so a run cannot be approved twice.
    if approve:
        run.update(status="executing", approved_by=user)
        db.log(run, f"Approved by {user}")
        spawn(deliver(run))
    else:
        run.update(status="rejected", approved_by=user, finished=time.time())
        db.log(run, f"Rejected by {user}")


async def deliver(run, delay=1.0):
    for attempt in range(1, 4):
        try:
            result = await integrations.execute(run, attempt)
            run.setdefault("retry_history", []).append(
                {
                    "attempt": attempt,
                    "status": "succeeded",
                    "detail": result,
                    "t": time.time(),
                }
            )
            run.update(status="completed", finished=time.time())
            return db.log(run, result)
        except integrations.Transient as e:
            run.setdefault("retry_history", []).append(
                {
                    "attempt": attempt,
                    "status": "failed",
                    "detail": str(e),
                    "t": time.time(),
                }
            )
            db.log(run, f"Attempt {attempt}/3 failed: {e}", "warning")
            if attempt < 3:
                run["retries"] += 1
                await asyncio.sleep(delay * 2 ** (attempt - 1))
        except Exception as e:
            run.setdefault("retry_history", []).append(
                {
                    "attempt": attempt,
                    "status": "error",
                    "detail": str(e),
                    "t": time.time(),
                }
            )
            return fail(run, e)
    fail(run, "Gave up after 3 attempts")


async def scheduler():
    """Automates repetitive work: starts due workflows. Actions still wait for approval."""
    while True:
        for wf in db.all_("workflows"):
            every = wf.get("every_minutes", 0)
            busy = any(
                r["workflow_id"] == wf["id"] and r["status"] in ACTIVE
                for r in db.all_("runs")
            )
            if (
                wf["enabled"]
                and every
                and not busy
                and time.time() - wf.get("last_auto", 0) >= every * 60
            ):
                wf["last_auto"] = time.time()
                db.save("workflows", wf)
                start(wf, "scheduler")
        await asyncio.sleep(20)


def recover():
    for run in db.all_("runs"):
        if run["status"] in ("running", "executing"):
            fail(run, "Interrupted by a server restart")


def seed():
    if db.all_("workflows"):
        return
    for i, name, source, action, text in [
        (
            "lead",
            "Follow up a stale lead",
            "crm",
            "send_email",
            "Draft a short follow-up for a lead not contacted in 7+ days.",
        ),
        (
            "ticket",
            "Reply to a support ticket",
            "helpdesk",
            "send_email",
            "Draft a reply to the open ticket. Say the charge will be investigated.",
        ),
        (
            "invoice",
            "Overdue invoice reminder",
            "billing",
            "send_email",
            "Draft a polite reminder for the most overdue invoice.",
        ),
    ]:
        db.save(
            "workflows",
            {
                "id": i,
                "name": name,
                "source": source,
                "action": action,
                "instructions": text,
                "every_minutes": 0,
                "enabled": True,
            },
        )
