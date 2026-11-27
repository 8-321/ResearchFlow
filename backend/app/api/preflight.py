from __future__ import annotations

from fastapi import APIRouter

from ..services.compliance import run_preflight

router = APIRouter()


@router.get("/preflight")
def preflight() -> dict:
    return run_preflight()
