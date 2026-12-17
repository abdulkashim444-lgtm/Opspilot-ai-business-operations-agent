import asyncio
import hashlib
import hmac
import os
import secrets
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import db, engine, integrations

SECRET = os.getenv("SECRET_KEY") or secrets.token_hex(32)
ROLES = {
    "admin": {"view", "run", "approve", "manage"},
    "approver": {"view", "approve"},
    "operator": {"view", "run"},
    "viewer": {"view"},
    "demo": {"view", "run", "approve"},
}
FAILS = {}
DEMO_LOGINS = {}
DEMO_RUNS = {}

DEMO_LOGIN_WINDOW = 300
DEMO_LOGIN_MAX = 10
DEMO_RUN_WINDOW = 600
DEMO_RUN_MAX = 5
DEMO_TOKEN_TTL = 3600


def sign(text):
    return hmac.new(SECRET.encode(), text.encode(), hashlib.sha256).hexdigest()


def _prune(bucket, key, window):
    now = time.time()
    recent = [t for t in bucket.get(key, []) if now - t < window]
    bucket[key] = recent
    return recent


def need(permission):
    async def check(authorization: str = Header("")):
        try:
            user, expiry, sig = authorization.removeprefix("Bearer ").split(":")
            valid = (
                user in ROLES
                and hmac.compare_digest(
                    sig.encode(), sign(f"{user}:{expiry}").encode()
                )
                and int(expiry) > time.time()
            )
        except ValueError:
            valid = False
        if not valid:
            raise HTTPException(401, "Please sign in")
        if permission not in ROLES[user]:
            raise HTTPException(403, f"Your role ({user}) cannot {permission}")
        return user

    return Depends(check)


@asynccontextmanager
async def lifespan(app):
    engine.seed()
    engine.recover()
    job = asyncio.create_task(engine.scheduler())
    yield
    job.cancel()


app = FastAPI(title="OpsPilot — AI Business Operations Agent", lifespan=lifespan)


class Login(BaseModel):
    username: str
    password: str


class Workflow(BaseModel):
    name: str = Field(min_length=3, max_length=80)
    instructions: str = Field(min_length=10, max_length=1000)
    source: Literal["billing", "helpdesk", "crm"]
    action: Literal["send_email", "post_message"]
    every_minutes: int = Field(0, ge=0, le=10080)
    enabled: bool = True


class Decision(BaseModel):
    approve: bool


def find(table, key):
    item = db.get(table, key)
    if not item:
        raise HTTPException(404, "Not found")
    return item


def _static_dir():
    root = Path(__file__).parent.parent
    for candidate in ("dist", "static"):
        d = root / candidate
        if (d / "index.html").exists():
            return d
    return None


@app.get("/health")
async def health():
    return {"ok": True}


@app.post("/api/login")
async def login(body: Login, request: Request):
    ip = request.client.host if request.client else "unknown"
    recent = _prune(FAILS, ip, 300)
    if len(recent) >= 10:
        raise HTTPException(429, "Too many failed sign-ins; wait 5 minutes")
    if body.username == "demo":
        raise HTTPException(403, "Use /api/demo-login for restricted demo sessions")
    password = (
        os.getenv(f"{body.username.upper()}_PASSWORD")
        if body.username in ROLES
        else None
    )
    if not password or not hmac.compare_digest(
        password.encode(), body.password.encode()
    ):
        FAILS[ip] = recent + [time.time()]
        raise HTTPException(401, "Wrong username or password")
    expiry = int(time.time()) + 28800
    payload = f"{body.username}:{expiry}"
    return {
        "token": f"{payload}:{sign(payload)}",
        "role": body.username,
        "can": sorted(ROLES[body.username]),
        "expires_at": expiry,
        "simulated_only": False,
    }


@app.post("/api/demo-login")
async def demo_login(request: Request):
    ip = request.client.host if request.client else "unknown"
    recent = _prune(DEMO_LOGINS, ip, DEMO_LOGIN_WINDOW)
    if len(recent) >= DEMO_LOGIN_MAX:
        raise HTTPException(
            429, "Demo login rate limit reached; please wait a few minutes"
        )
    DEMO_LOGINS[ip] = recent + [time.time()]
    expiry = int(time.time()) + DEMO_TOKEN_TTL
    payload = f"demo:{expiry}"
    return {
        "token": f"{payload}:{sign(payload)}",
        "role": "demo",
        "can": sorted(ROLES["demo"]),
        "expires_at": expiry,
        "simulated_only": True,
        "limits": {
            "max_runs_per_window": DEMO_RUN_MAX,
            "window_seconds": DEMO_RUN_WINDOW,
            "max_concurrent_runs": 1,
        },
    }


@app.get("/api/state")
async def state(request: Request, user=need("view")):
    runs = db.all_("runs")
    count = lambda s: sum(r["status"] == s for r in runs)
    done, failed = count("completed"), count("failed")
    ip = request.client.host if request.client else "unknown"
    demo_recent = _prune(DEMO_RUNS, ip, DEMO_RUN_WINDOW) if user == "demo" else []
    return {
        "workflows": db.all_("workflows"),
        "runs": runs[:50],
        "integrations": integrations.status(),
        "role": user,
        "can": sorted(ROLES[user]),
        "simulated_only": user == "demo",
        "demo_quota": (
            {
                "used": len(demo_recent),
                "limit": DEMO_RUN_MAX,
                "window_seconds": DEMO_RUN_WINDOW,
            }
            if user == "demo"
            else None
        ),
        "metrics": {
            "total runs": len(runs),
            "awaiting approval": count("awaiting_approval"),
            "completed": done,
            "failed": failed,
            "rejected": count("rejected"),
            "retries": sum(r.get("retries", 0) for r in runs),
            "success rate": f"{round(100 * done / (done + failed))}%"
            if done + failed
            else "n/a",
        },
    }


@app.get("/api/workflows")
async def list_workflows(user=need("view")):
    return {"workflows": db.all_("workflows")}


@app.post("/api/workflows", status_code=201)
async def create(body: Workflow, user=need("manage")):
    return db.save("workflows", {"id": uuid.uuid4().hex[:8], **body.model_dump()})


@app.put("/api/workflows/{wid}")
async def update(wid: str, body: Workflow, user=need("manage")):
    return db.save("workflows", {**find("workflows", wid), **body.model_dump()})


@app.delete("/api/workflows/{wid}")
async def remove(wid: str, user=need("manage")):
    find("workflows", wid)
    db.delete("workflows", wid)
    return {"ok": True}


@app.post("/api/workflows/{wid}/run", status_code=201)
async def run_now(wid: str, request: Request, user=need("run")):
    wf = find("workflows", wid)
    if not wf["enabled"]:
        raise HTTPException(409, "Workflow is disabled")
    if user == "demo":
        if wf["action"] == "post_message" and integrations.status()["slack"] == "LIVE":
            raise HTTPException(
                403,
                "Demo sessions are restricted to simulated workflows and cannot invoke LIVE Slack",
            )
        ip = request.client.host if request.client else "unknown"
        recent = _prune(DEMO_RUNS, ip, DEMO_RUN_WINDOW)
        if len(recent) >= DEMO_RUN_MAX:
            raise HTTPException(
                429,
                f"Demo limit reached ({DEMO_RUN_MAX} runs per {DEMO_RUN_WINDOW // 60} minutes)",
            )
        active_demo = [
            r
            for r in db.all_("runs")
            if r.get("demo") and r["status"] in ("running", "executing")
        ]
        if active_demo:
            raise HTTPException(
                429, "A demo run is already running; wait for it to finish"
            )
        DEMO_RUNS[ip] = recent + [time.time()]
        return engine.start(wf, user, demo=True)

    if not os.getenv("ANTHROPIC_API_KEY"):
        raise HTTPException(503, "Server has no ANTHROPIC_API_KEY")
    if sum(r["status"] == "running" for r in db.all_("runs")) >= 3:
        raise HTTPException(429, "Too many runs in progress")
    return engine.start(wf, user, demo=False)


@app.get("/api/runs/{rid}")
async def get_run(rid: str, user=need("view")):
    run = find("runs", rid)
    outbox = db.get("outbox", rid)
    return {**run, "outbox": outbox}


def _apply_decision(rid: str, approve: bool, user: str):
    run = find("runs", rid)
    if user == "demo" and not run.get("demo"):
        raise HTTPException(403, "Demo users can only decide on simulated demo runs")
    if run["status"] != "awaiting_approval":
        raise HTTPException(409, "This run is not awaiting approval")
    engine.decide(run, approve, user)
    return run


@app.post("/api/runs/{rid}/decision")
async def decision(rid: str, body: Decision, user=need("approve")):
    return _apply_decision(rid, body.approve, user)


@app.post("/api/runs/{rid}/approve")
async def approve_run(rid: str, user=need("approve")):
    return _apply_decision(rid, True, user)


@app.post("/api/runs/{rid}/reject")
async def reject_run(rid: str, user=need("approve")):
    return _apply_decision(rid, False, user)


@app.post("/api/runs/{rid}/retry")
async def retry(rid: str, user=need("run")):
    run = find("runs", rid)
    if user == "demo" and not run.get("demo"):
        raise HTTPException(403, "Demo users can only retry simulated demo runs")
    if run["status"] != "failed":
        raise HTTPException(409, "Only failed runs can be retried")
    if run["proposal"]:  # go back through approval before acting again
        run.update(status="awaiting_approval", finished=None)
        db.log(run, f"Retry requested by {user}; approval required again")
        return run
    return engine.start(
        find("workflows", run["workflow_id"]), user, demo=(user == "demo")
    )


_sdir = _static_dir()
if _sdir and (_sdir / "assets").exists():
    app.mount("/assets", StaticFiles(directory=_sdir / "assets"), name="assets")


@app.get("/{full_path:path}")
async def spa_fallback(full_path: str):
    if full_path.startswith("api/") or full_path == "api":
        raise HTTPException(404, "Not found")
    sdir = _static_dir()
    if not sdir:
        raise HTTPException(404, "Frontend build not found")
    candidate = sdir / full_path
    if full_path and candidate.is_file():
        return FileResponse(candidate)
    return FileResponse(sdir / "index.html")
