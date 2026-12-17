"""End-to-end API test with a scripted model (no API key or network)."""
import os
import tempfile
import time

os.environ.update(
    DB_PATH=tempfile.mktemp(),
    ADMIN_PASSWORD="a",
    VIEWER_PASSWORD="v",
    OPERATOR_PASSWORD="o",
    APPROVER_PASSWORD="ap",
    ANTHROPIC_API_KEY="test",
)

from fastapi.testclient import TestClient
from app import agent, main
from app.main import app


async def fake_api(body):
    def use(i, name, **a):
        return {"content": [{"type": "tool_use", "id": i, "name": name, "input": a}]}

    n = len(body["messages"])
    if n == 1:
        return use("1", "read_records")
    to = "evil@attacker.example" if n == 3 else "accounts@acme.example"
    return use(
        str(n),
        "propose_action",
        recipient=to,
        subject="Reminder",
        body="Please pay",
        reasoning="Overdue",
    )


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
        auth = lambda u, p: {
            "Authorization": "Bearer "
            + c.post("/api/login", json={"username": u, "password": p}).json()["token"]
        }
        admin, viewer = auth("admin", "a"), auth("viewer", "v")
        assert c.get("/api/state").status_code == 401
        assert c.post("/api/workflows/invoice/run", headers=viewer).status_code == 403
        rid = c.post("/api/workflows/invoice/run", headers=admin).json()["id"]
        run = wait(c, admin, "awaiting_approval")
        assert run["proposal"]["recipient"] == "accounts@acme.example"
        assert len(run["source_records"]) > 0
        assert len(run["policy_checks"]) >= 3
        url = f"/api/runs/{rid}/decision"
        assert c.post(url, headers=viewer, json={"approve": True}).status_code == 403
        assert c.post(url, headers=admin, json={"approve": True}).status_code == 200
        assert c.post(url, headers=admin, json={"approve": True}).status_code == 409
        done = wait(c, admin, "completed")
        assert done["retries"] == 1
        assert any("Policy" in x["message"] for x in done["logs"])


def test_demo_isolation_and_rate_limits(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setenv("SLACK_WEBHOOK_URL", "https://hooks.slack.example/services/test")
    main.DEMO_LOGINS.clear()
    main.DEMO_RUNS.clear()

    with TestClient(app) as c:
        admin_token = c.post(
            "/api/login", json={"username": "admin", "password": "a"}
        ).json()["token"]
        admin = {"Authorization": f"Bearer {admin_token}"}

        # Create a Slack workflow as admin while Slack is LIVE
        slack_wf = c.post(
            "/api/workflows",
            headers=admin,
            json={
                "name": "Live Slack Alert",
                "instructions": "Post a billing summary to Slack channel.",
                "source": "billing",
                "action": "post_message",
                "every_minutes": 0,
                "enabled": True,
            },
        )
        assert slack_wf.status_code == 201
        slack_wid = slack_wf.json()["id"]

        # Demo sign-in must work without any password or API key
        demo_res = c.post("/api/demo-login")
        assert demo_res.status_code == 200
        demo_data = demo_res.json()
        assert demo_data["role"] == "demo"
        assert demo_data["simulated_only"] is True
        demo = {"Authorization": f"Bearer {demo_data['token']}"}

        # Demo cannot mutate workflows
        assert (
            c.post(
                "/api/workflows",
                headers=demo,
                json={
                    "name": "Blocked",
                    "instructions": "Should be forbidden for demo.",
                    "source": "crm",
                    "action": "send_email",
                    "every_minutes": 0,
                    "enabled": True,
                },
            ).status_code
            == 403
        )
        assert c.delete(f"/api/workflows/{slack_wid}", headers=demo).status_code == 403

        # Demo cannot trigger LIVE Slack workflow
        assert c.post(f"/api/workflows/{slack_wid}/run", headers=demo).status_code == 403

        # Demo can run and approve a simulated workflow
        r_run = c.post("/api/workflows/invoice/run", headers=demo)
        assert r_run.status_code == 201
        rid = r_run.json()["id"]
        run = wait(c, demo, "awaiting_approval")
        assert run["demo"] is True
        assert c.post(f"/api/runs/{rid}/approve", headers=demo).status_code == 200
        done = wait(c, demo, "completed")
        detail = c.get(f"/api/runs/{rid}", headers=demo).json()
        assert detail["outbox"]["live"] is False
