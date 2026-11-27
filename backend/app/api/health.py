from __future__ import annotations

from fastapi import APIRouter

from ..config import APP_VERSION, PARSE_RULE_VERSION, PHASE, settings
from ..db.sqlite import db_healthy
from ..util import now_iso

router = APIRouter()


@router.get("/health")
def health() -> dict:
    return {
        "status": "ok" if db_healthy() else "degraded",
        "app_version": APP_VERSION,
        "phase": PHASE,
        "time": now_iso(),
        "db": {"ok": db_healthy()},
        "bind": {"host": settings.host, "loopback_only": settings.host in {"127.0.0.1", "localhost"}},
        "connectors": {"enabled": False, "mode": "disabled_in_phase1"},
        "parse_rule_version": PARSE_RULE_VERSION,
    }
