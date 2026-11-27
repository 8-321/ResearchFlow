from __future__ import annotations

import os
import shutil
import tempfile

import pytest

TEST_DATA_DIR = tempfile.mkdtemp(prefix="researchflow-test-")
os.environ["RESEARCHFLOW_DATA_DIR"] = TEST_DATA_DIR
os.environ["RESEARCHFLOW_ZOTERO_PLUGIN_DIR"] = str(os.path.join(TEST_DATA_DIR, "plugins"))
os.environ["RESEARCHFLOW_ZOTERO_AUTOCONFIG"] = str(os.path.join(TEST_DATA_DIR, "autoconfig.js"))

from fastapi.testclient import TestClient  # noqa: E402

from app.db.sqlite import get_conn, init_db  # noqa: E402
from app.main import app  # noqa: E402

init_db()


@pytest.fixture(scope="session", autouse=True)
def _cleanup():
    yield
    shutil.rmtree(TEST_DATA_DIR, ignore_errors=True)


@pytest.fixture(autouse=True)
def clean_tables():
    with get_conn() as conn:
        for table in ("search_runs", "jobs", "audit_log", "search_plan_providers", "search_plan_assumptions", "search_plan_filters", "search_plan_terms", "search_plans"):
            conn.execute(f"DELETE FROM {table}")
    yield


@pytest.fixture()
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def make_plan(client):
    def _make(text: str, structured: dict | None = None, parse: bool = True):
        response = client.post("/api/plans", json={"user_request_original": text, "structured": structured or {}})
        assert response.status_code == 201, response.text
        plan = response.json()
        if parse:
            parsed = client.post(f"/api/plans/{plan['plan_id']}/parse")
            assert parsed.status_code == 200, parsed.text
            plan = parsed.json()
        return plan

    return _make
