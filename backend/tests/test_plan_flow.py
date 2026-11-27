from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

CURRENT_YEAR = datetime.now(ZoneInfo("Asia/Shanghai")).year


def _confirm(client, plan_id: str):
    return client.post(
        f"/api/plans/{plan_id}/confirm",
        json={"confirmed_by_user": True, "acknowledged_scope": True},
    )


def test_original_request_is_preserved_verbatim(make_plan, client):
    original = "  帮我找\n纤维素基摩擦纳米发电机 的高质量综述。  "
    plan = make_plan(original, {"topic": "纤维素基摩擦纳米发电机"})
    assert plan["user_request_original"] == original
    assert client.get(f"/api/plans/{plan['plan_id']}").json()["user_request_original"] == original


def test_high_quality_review_does_not_add_hidden_filters(make_plan):
    plan = make_plan("帮我找纤维素基摩擦纳米发电机的高质量综述", {"topic": "纤维素基摩擦纳米发电机"})
    assert plan["scope"]["date_range"]["mode"] == "unrestricted"
    assert plan["scope"]["publication_types"]["selected"] == ["review"]
    assert plan["scope"]["languages"]["mode"] == "unrestricted"
    assert plan["exclusion_criteria"] == []
    assert not any(item["field"] == "journal_metrics" and item["enabled"] for item in plan["filters"])
    assert plan["plan_revision"] == 1


def test_last_five_years_research_article(make_plan):
    plan = make_plan("找近五年的研究论文", {"topic": "摩擦纳米发电机"})
    date = plan["scope"]["date_range"]
    assert date["mode"] == "custom"
    assert date["start"] == CURRENT_YEAR - 4
    assert date["end"] == CURRENT_YEAR
    assert plan["scope"]["publication_types"]["selected"] == ["research_article"]
    assert plan["scope"]["languages"]["mode"] == "unrestricted"
    assert plan["exclusion_criteria"] == []
    assert not any(item["field"] == "journal_metrics" and item["enabled"] for item in plan["filters"])


def test_exclusions_are_parsed_and_do_not_become_selected_types(make_plan):
    plan = make_plan("找近五年英文综述，排除专利", {"topic": "摩擦纳米发电机"})
    assert plan["scope"]["languages"]["selected"] == ["en"]
    assert plan["scope"]["publication_types"]["selected"] == ["review"]
    assert "专利" in plan["exclusion_criteria"]
    assert "patent" not in plan["scope"]["publication_types"]["selected"]


def test_missing_topic_returns_422(client):
    response = client.post("/api/plans", json={"user_request_original": "帮我找文献"})
    assert response.status_code == 201
    parsed = client.post(f"/api/plans/{response.json()['plan_id']}/parse")
    assert parsed.status_code == 422
    assert parsed.json()["error"]["code"] == "topic_required"


def test_unconfirmed_plan_cannot_create_run(make_plan, client):
    plan = make_plan("找近五年研究论文", {"topic": "摩擦纳米发电机"})
    response = client.post("/api/search-runs", json={"plan_id": plan["plan_id"]})
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "plan_not_confirmed"


def test_confirm_requires_explicit_acknowledgement(make_plan, client):
    plan = make_plan("找近五年研究论文", {"topic": "摩擦纳米发电机"})
    response = client.post(f"/api/plans/{plan['plan_id']}/confirm", json={"confirmed_by_user": True, "acknowledged_scope": False})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "confirmation_incomplete"


def test_confirmed_plan_creates_zero_connector_calls(make_plan, client):
    plan = make_plan("找近五年研究论文", {"topic": "摩擦纳米发电机"})
    confirmed = _confirm(client, plan["plan_id"])
    assert confirmed.status_code == 200
    assert confirmed.json()["status"] == "confirmed"
    assert confirmed.json()["confirmed_revision"] == confirmed.json()["plan_revision"]
    run = client.post("/api/search-runs", json={"plan_id": plan["plan_id"]})
    assert run.status_code == 201
    body = run.json()
    assert body["connector_calls"] == 0
    assert body["execution_mode"] == "disabled_in_phase1"
    assert "未发起任何外部请求" in body["note"]
    assert client.get(f"/api/plans/{plan['plan_id']}").json()["status"] == "confirmed"
    duplicate = client.post("/api/search-runs", json={"plan_id": plan["plan_id"]})
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "run_already_exists"
    runs = client.get(f"/api/plans/{plan['plan_id']}/runs").json()["runs"]
    assert len(runs) == 1 and runs[0]["status"] == "queued"


def test_restrictive_edit_invalidates_confirmation(make_plan, client):
    plan = make_plan("找近五年研究论文", {"topic": "摩擦纳米发电机"})
    assert _confirm(client, plan["plan_id"]).status_code == 200
    edited = client.patch(f"/api/plans/{plan['plan_id']}", json={"research_question": "新的研究问题"})
    assert edited.status_code == 200
    body = edited.json()
    assert body["status"] == "preview_ready"
    assert body["plan_revision"] == plan["plan_revision"] + 1
    assert body["confirmed_at"] is None
    assert body["confirmed_revision"] is None
    retry = client.post("/api/search-runs", json={"plan_id": plan["plan_id"]})
    assert retry.status_code == 409
    assert retry.json()["error"]["code"] == "plan_not_confirmed"


def test_notes_only_edit_keeps_confirmation(make_plan, client):
    plan = make_plan("找近五年研究论文", {"topic": "摩擦纳米发电机"})
    assert _confirm(client, plan["plan_id"]).status_code == 200
    edited = client.patch(f"/api/plans/{plan['plan_id']}", json={"notes": "仅内部备注，不影响检索"})
    assert edited.status_code == 200
    body = edited.json()
    assert body["status"] == "confirmed"
    assert body["confirmed_at"] is not None
    assert body["plan_revision"] == plan["plan_revision"]


def test_term_toggle_invalidates_confirmation(make_plan, client):
    plan = make_plan("找摩擦纳米发电机的综述", {"topic": "摩擦纳米发电机"})
    assert _confirm(client, plan["plan_id"]).status_code == 200
    term = plan["terms"][0]
    edited = client.patch(f"/api/plans/{plan['plan_id']}/terms/{term['term_id']}", json={"enabled": False})
    assert edited.status_code == 200
    assert edited.json()["status"] == "preview_ready"
    assert edited.json()["confirmed_at"] is None


def test_provider_toggle_updates_query_previews(make_plan, client):
    plan = make_plan("找摩擦纳米发电机的综述", {"topic": "摩擦纳米发电机"})
    crossref = next(item for item in plan["providers"] if item["provider_name"] == "Crossref")
    edited = client.patch(f"/api/plans/{plan['plan_id']}/providers/{crossref['provider_row_id']}", json={"enabled": False})
    assert edited.status_code == 200
    providers = {item["provider_name"]: item["enabled"] for item in edited.json()["providers"]}
    assert providers["Crossref"] is False
    previews = {item["provider"] for item in edited.json()["query_previews"]}
    assert "Crossref" not in previews


def test_audit_log_records_actions_and_redacts_secrets(make_plan, client):
    plan = make_plan("找摩擦纳米发电机的综述", {"topic": "摩擦纳米发电机", "notes": "token=should-not-appear"})
    assert _confirm(client, plan["plan_id"]).status_code == 200
    client.patch(f"/api/plans/{plan['plan_id']}", json={"research_question": "改过的问题"})
    entries = client.get(f"/api/plans/{plan['plan_id']}/audit").json()["entries"]
    actions = {entry["action"] for entry in entries}
    assert {"plan.create", "plan.parse", "plan.confirm", "plan.edit"} <= actions
    assert "should-not-appear" not in str(entries)


def test_plan_survives_restart(make_plan):
    plan = make_plan("找近五年研究论文", {"topic": "摩擦纳米发电机"})
    from fastapi.testclient import TestClient

    from app.main import app as fresh_app

    with TestClient(fresh_app) as first:
        assert first.post(
            f"/api/plans/{plan['plan_id']}/confirm",
            json={"confirmed_by_user": True, "acknowledged_scope": True},
        ).status_code == 200
    with TestClient(fresh_app) as fresh:
        restored = fresh.get(f"/api/plans/{plan['plan_id']}")
    assert restored.status_code == 200
    body = restored.json()
    assert body["status"] == "confirmed"
    assert body["confirmed_revision"] == body["plan_revision"]

def test_cancel_plan_blocks_run_and_is_audited(make_plan, client):
    plan = make_plan("找近五年研究论文", {"topic": "摩擦纳米发电机"})
    cancelled = client.post(f"/api/plans/{plan['plan_id']}/cancel")
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    run = client.post("/api/search-runs", json={"plan_id": plan["plan_id"]})
    assert run.status_code == 409
    assert run.json()["error"]["code"] == "plan_not_confirmed"
    actions = {entry["action"] for entry in client.get(f"/api/plans/{plan['plan_id']}/audit").json()["entries"]}
    assert "plan.cancel" in actions
