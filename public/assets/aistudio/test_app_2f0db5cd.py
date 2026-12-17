"""End-to-end API test with a scripted model (no API key or network)."""
import os, tempfile, time
os.environ.update(DB_PATH=tempfile.mktemp(), ADMIN_PASSWORD="a", VIEWER_PASSWORD="v", ANTHROPIC_API_KEY="test")
from fastapi.testclient import TestClient
from app import agent
from app.main import app

async def fake_api(body):
    def use(i, name, **a):
        return {"content": [{"type": "tool_use", "id": i, "name": name, "input": a}]}
    n = len(body["messages"])
    if n == 1:
        return use("1", "read_records")
    to = "evil@attacker.example" if n == 3 else "accounts@acme.example"
    return use(str(n), "propose_action", recipient=to, subject="Reminder", body="Please pay", reasoning="Overdue")

def wait(c, h, status):
    for _ in range(80):
        run = c.get("/api/state", headers=h).json()["runs"][0]
        if run["status"] == status:
            return run
        time.sleep(0.1)
    raise AssertionError(run)

def test_flow(monkeypatch):
    monkeypatch.setattr(agent, "call_api", fake_api)
    with TestClient(app) as c:
        auth = lambda u, p: {"Authorization": "Bearer " + c.post("/api/login", json={"username": u, "password": p}).json()["token"]}
        admin, viewer = auth("admin", "a"), auth("viewer", "v")
        assert c.get("/api/state").status_code == 401
        assert c.post("/api/workflows/invoice/run", headers=viewer).status_code == 403
        rid = c.post("/api/workflows/invoice/run", headers=admin).json()["id"]
        run = wait(c, admin, "awaiting_approval")
        assert run["proposal"]["recipient"] == "accounts@acme.example"
        url = f"/api/runs/{rid}/decision"
        assert c.post(url, headers=viewer, json={"approve": True}).status_code == 403
        assert c.post(url, headers=admin, json={"approve": True}).status_code == 200
        assert c.post(url, headers=admin, json={"approve": True}).status_code == 409
        done = wait(c, admin, "completed")
        assert done["retries"] == 1
        assert any("Policy" in x["message"] for x in done["logs"])
