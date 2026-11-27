from __future__ import annotations

from app.util import redact


def test_health_does_not_leak_paths_or_secrets(client):
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["db"]["ok"] is True
    assert body["connectors"]["enabled"] is False
    assert body["bind"]["loopback_only"] is True
    text = response.text
    assert "sqlite" not in text
    assert "C:\\\\" not in text and "D:\\\\" not in text
    assert "api_key" not in text.lower()


def test_security_headers(client):
    response = client.get("/api/templates")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["cache-control"] == "no-store"


def test_preflight_is_read_only_and_lists_expected_items(client):
    response = client.get("/api/preflight")
    assert response.status_code == 200
    body = response.json()
    assert body["mode"] == "read_only"
    assert body["connectors_enabled"] is False
    ids = {item["id"] for item in body["items"]}
    assert ids == {"zotero.scihub", "zotero.autoconfig", "local.sentence_pair"}
    assert "未修改 Zotero" in body["note"]


def test_templates_are_editable_text_only(client):
    response = client.get("/api/templates")
    templates = response.json()["templates"]
    assert len(templates) == 5
    assert all("【" in item["text"] for item in templates)
    assert response.json()["note"].startswith("模板只填充")

def test_redact_masks_inline_secret_values():
    cleaned = redact("token=should-not-appear; api_key: abc123; note=ok")
    assert "should-not-appear" not in cleaned
    assert "abc123" not in cleaned
    assert cleaned.count("[redacted]") == 2
    assert "note=ok" in cleaned
