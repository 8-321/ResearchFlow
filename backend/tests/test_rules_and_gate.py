from __future__ import annotations

import hashlib
import socket

from app.config import settings
from app.services import rules
from app.services.query_compiler import compile_queries


def test_unrestricted_scope_is_explicit_not_empty_exclusion(make_plan):
    plan = make_plan("找摩擦纳米发电机的文献", {"topic": "摩擦纳米发电机"})
    assert plan["scope"]["publication_types"] == {"mode": "unrestricted", "selected": [], "match": "any"}
    assert plan["scope"]["languages"] == {"mode": "unrestricted", "selected": []}


def test_query_compiler_adds_no_filters_when_none_specified():
    terms = [{"concept_group": "A", "term": "triboelectric nanogenerator", "language": "en", "enabled": True}]
    providers = [{"provider_name": "OpenAlex", "enabled": True}]
    scope = {
        "date_range": {"mode": "unrestricted"},
        "publication_types": {"selected": []},
        "languages": {"selected": []},
        "venue": {"selected": []},
        "authors": {"selected": []},
    }
    preview = compile_queries(terms, scope, providers)[0]
    assert preview["query"].startswith("search=")
    assert "filter=" not in preview["query"]
    assert preview["not_executed"] is True


def test_query_compiler_uses_explicit_date_and_language():
    terms = [{"concept_group": "A", "term": "cellulose", "language": "en", "enabled": True}]
    providers = [{"provider_name": "OpenAlex", "enabled": True}]
    scope = {
        "date_range": {"mode": "custom", "start": 2022, "end": 2026},
        "publication_types": {"selected": ["review"]},
        "languages": {"selected": ["en"]},
        "venue": {"selected": []},
        "authors": {"selected": []},
    }
    query = compile_queries(terms, scope, providers)[0]["query"]
    assert "from_publication_date:2022-01-01" in query
    assert "to_publication_date:2026-12-31" in query
    assert "language:en" in query
    assert "type:review" in query


def test_query_compiler_escapes_quotes():
    terms = [{"concept_group": "A", "term": 'a "quoted" term', "language": "en", "enabled": True}]
    providers = [{"provider_name": "OpenAlex", "enabled": True}]
    scope = {"date_range": {"mode": "unrestricted"}, "publication_types": {"selected": []}, "languages": {"selected": []}, "venue": {"selected": []}, "authors": {"selected": []}}
    query = compile_queries(terms, scope, providers)[0]["query"]
    assert '\\"quoted\\"' in query


def test_rules_never_default_to_recent_years_or_english():
    result = rules.parse_request("帮我找摩擦纳米发电机的综述", {"topic": "摩擦纳米发电机"})
    assert result.date.mode == "unrestricted"
    assert result.languages == []
    assert result.exclusions == []


def test_no_outbound_network_during_full_flow(make_plan, client, monkeypatch):
    def deny(*args, **kwargs):
        raise AssertionError("Phase 1 must not open any outbound connection")

    monkeypatch.setattr(socket.socket, "connect", deny)
    monkeypatch.setattr(socket, "create_connection", deny)
    plan = make_plan("找近五年研究论文", {"topic": "摩擦纳米发电机"})
    assert client.post(
        f"/api/plans/{plan['plan_id']}/confirm",
        json={"confirmed_by_user": True, "acknowledged_scope": True},
    ).status_code == 200
    assert client.post("/api/search-runs", json={"plan_id": plan["plan_id"]}).status_code == 201


def test_original_files_are_byte_identical(make_plan, client):
    sample = settings.originals_dir / "phase1-test.pdf"
    sample.parent.mkdir(parents=True, exist_ok=True)
    payload = b"%PDF-1.4\nphase1-fixture\n"
    sample.write_bytes(payload)
    before = hashlib.sha256(sample.read_bytes()).hexdigest()
    plan = make_plan("找近五年研究论文", {"topic": "摩擦纳米发电机"})
    client.post(
        f"/api/plans/{plan['plan_id']}/confirm",
        json={"confirmed_by_user": True, "acknowledged_scope": True},
    )
    client.post("/api/search-runs", json={"plan_id": plan["plan_id"]})
    after = hashlib.sha256(sample.read_bytes()).hexdigest()
    assert before == after
    assert sample.read_bytes() == payload


def test_object_fragments_do_not_become_extra_concepts(make_plan):
    plan = make_plan(
        "围绕纤维素基摩擦纳米发电机寻找近五年高质量综述",
        {"topic": "纤维素基摩擦纳米发电机", "object": "纤维素纳米纤维薄膜"},
    )
    groups = {term["concept_group"] for term in plan["terms"]}
    assert groups == {"纤维素", "摩擦纳米发电机"}
    assert all(term["term"] != "膜" for term in plan["terms"])
    assert [term["term"] for term in plan["terms"]].count("纤维素") == 1

def test_query_compiler_does_not_emit_invalid_other_language():
    terms = [{"concept_group": "A", "term": "cellulose", "language": "en", "enabled": True}]
    providers = [{"provider_name": "OpenAlex", "enabled": True}]
    scope = {
        "date_range": {"mode": "unrestricted"},
        "publication_types": {"selected": []},
        "languages": {"selected": ["other"]},
        "venue": {"selected": []},
        "authors": {"selected": []},
    }
    preview = compile_queries(terms, scope, providers)[0]
    assert "language:" not in preview["query"]
    assert any("其他语言" in item for item in preview["limitations"])
