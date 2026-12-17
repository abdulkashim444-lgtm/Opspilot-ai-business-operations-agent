import asyncio, hashlib, hmac, os, secrets, time, uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from . import db, engine, integrations

SECRET = os.getenv("SECRET_KEY") or secrets.token_hex(32)
ROLES = {"admin": {"view", "run", "approve", "manage"}, "approver": {"view", "approve"},
         "operator": {"view", "run"}, "viewer": {"view"}}
FAILS = {}

def sign(text):
    return hmac.new(SECRET.encode(), text.encode(), hashlib.sha256).hexdigest()

def need(permission):
    async def check(authorization: str = Header("")):
        try:
            user, expiry, sig = authorization.removeprefix("Bearer ").split(":")
            valid = hmac.compare_digest(sig.encode(), sign(f"{user}:{expiry}").encode()) and int(expiry) > time.time()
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

app = FastAPI(title="AI Business Operations Agent", lifespan=lifespan)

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

@app.get("/")
async def index():
    return FileResponse(Path(__file__).parent.parent / "static" / "index.html")

@app.get("/health")
async def health():
    return {"ok": True}

@app.post("/api/login")
async def login(body: Login, request: Request):
    ip = request.client.host
    recent = [t for t in FAILS.get(ip, []) if time.time() - t < 300]
    if len(recent) >= 10:
        raise HTTPException(429, "Too many failed sign-ins; wait 5 minutes")
    password = os.getenv(f"{body.username.upper()}_PASSWORD") if body.username in ROLES else None
    if not password or not hmac.compare_digest(password.encode(), body.password.encode()):
        FAILS[ip] = recent + [time.time()]
        raise HTTPException(401, "Wrong username or password")
    payload = f"{body.username}:{int(time.time()) + 28800}"
    return {"token": f"{payload}:{sign(payload)}", "can": sorted(ROLES[body.username])}

@app.get("/api/state")
async def state(user=need("view")):
    runs = db.all_("runs")
    count = lambda s: sum(r["status"] == s for r in runs)
    done, failed = count("completed"), count("failed")
    return {"workflows": db.all_("workflows"), "runs": runs[:50], "integrations": integrations.status(),
            "metrics": {"total runs": len(runs), "awaiting approval": count("awaiting_approval"),
                        "completed": done, "failed": failed, "rejected": count("rejected"),
                        "retries": sum(r["retries"] for r in runs),
                        "success rate": f"{round(100 * done / (done + failed))}%" if done + failed else "n/a"}}

@app.post("/api/workflows", status_code=201)
async def create(body: Workflow, user=need("manage")):
    return db.save("workflows", {"id": uuid.uuid4().hex[:8], **body.model_dump()})

@app.put("/api/workflows/{wid}")
async def update(wid: str, body: Workflow, user=need("manage")):
    return db.save("workflows", {**find("workflows", wid), **body.model_dump()})

@app.delete("/api/workflows/{wid}")
async def remove(wid: str, user=need("manage")):
    db.delete("workflows", wid)
    return {"ok": True}

@app.post("/api/workflows/{wid}/run", status_code=201)
async def run_now(wid: str, user=need("run")):
    wf = find("workflows", wid)
    if not wf["enabled"]:
        raise HTTPException(409, "Workflow is disabled")
    if not os.getenv("ANTHROPIC_API_KEY"):
        raise HTTPException(503, "Server has no ANTHROPIC_API_KEY")
    if sum(r["status"] == "running" for r in db.all_("runs")) >= 3:
        raise HTTPException(429, "Too many runs in progress")
    return engine.start(wf, user)

@app.post("/api/runs/{rid}/decision")
async def decision(rid: str, body: Decision, user=need("approve")):
    run = find("runs", rid)
    if run["status"] != "awaiting_approval":
        raise HTTPException(409, "This run is not awaiting approval")
    engine.decide(run, body.approve, user)
    return run

@app.post("/api/runs/{rid}/retry")
async def retry(rid: str, user=need("run")):
    run = find("runs", rid)
    if run["status"] != "failed":
        raise HTTPException(409, "Only failed runs can be retried")
    if run["proposal"]:  # go back through approval before acting again
        run.update(status="awaiting_approval", finished=None)
        db.log(run, f"Retry requested by {user}; approval required again")
        return run
    return engine.start(find("workflows", run["workflow_id"]), user)
