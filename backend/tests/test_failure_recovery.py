from __future__ import annotations

import pytest

from app.services import plan_service


def _confirm(client, plan_id: str):
    return client.post(
        f"/api/plans/{plan_id}/confirm",
        json={"confirmed_by_user": True, "acknowledged_scope": True},
    )


def test_run_creation_failure_rolls_back_and_retry_succeeds(make_plan, client, monkeypatch):
    plan = make_plan("找近五年研究论文", {"topic": "摩擦纳米发电机"})
    assert _confirm(client, plan["plan_id"]).status_code == 200

    original_audit = plan_service._audit
    calls = {"count": 0}

    def flaky_audit(conn, action, target, before, after):
        if action == "run.create" and calls["count"] == 0:
            calls["count"] += 1
            raise RuntimeError("simulated failure after inserts, before commit")
        return original_audit(conn, action, target, before, after)

    monkeypatch.setattr(plan_service, "_audit", flaky_audit)

    with pytest.raises(RuntimeError):
        client.post("/api/search-runs", json={"plan_id": plan["plan_id"]})

    assert client.get(f"/api/plans/{plan['plan_id']}/runs").json()["runs"] == []
    assert client.get(f"/api/plans/{plan['plan_id']}").json()["status"] == "confirmed"

    retry = client.post("/api/search-runs", json={"plan_id": plan["plan_id"]})
    assert retry.status_code == 201
    assert retry.json()["status"] == "queued"
    assert retry.json()["connector_calls"] == 0
    runs = client.get(f"/api/plans/{plan['plan_id']}/runs").json()["runs"]
    assert len(runs) == 1
    assert runs[0]["run_id"] == retry.json()["run_id"]
