from __future__ import annotations

from fastapi import APIRouter, Query

from ..domain.plan_state import DomainError
from ..models.plan import (
    ConfirmRequest,
    FilterPatch,
    PlanCreate,
    PlanPatch,
    ProviderPatch,
    SearchRunCreate,
    StructuredInput,
    TermCreate,
    TermPatch,
)
from ..services import plan_service

router = APIRouter()


@router.get("/plans")
def list_plans(limit: int = Query(default=20, ge=1, le=100)) -> dict:
    return {"plans": plan_service.list_plans(limit)}


@router.post("/plans", status_code=201)
def create_plan(payload: PlanCreate) -> dict:
    return plan_service.create_plan(payload)


@router.get("/plans/{plan_id}")
def get_plan(plan_id: str) -> dict:
    return plan_service.get_plan(plan_id)


@router.post("/plans/{plan_id}/parse")
def parse_plan(plan_id: str, structured: StructuredInput | None = None) -> dict:
    try:
        return plan_service.parse_plan(plan_id, structured)
    except ValueError as error:
        if str(error) == "topic_required":
            raise DomainError(
                "topic_required",
                "未能从输入中识别研究主题。请在“研究领域/主题”中补充一个具体主题，系统不会生成空泛检索式。",
                422,
            ) from error
        raise


@router.patch("/plans/{plan_id}")
def update_plan(plan_id: str, payload: PlanPatch) -> dict:
    return plan_service.update_plan(plan_id, payload)


@router.post("/plans/{plan_id}/terms", status_code=201)
def add_term(plan_id: str, payload: TermCreate) -> dict:
    return plan_service.add_term(plan_id, payload)


@router.patch("/plans/{plan_id}/terms/{term_id}")
def update_term(plan_id: str, term_id: str, payload: TermPatch) -> dict:
    return plan_service.update_term(plan_id, term_id, payload)


@router.delete("/plans/{plan_id}/terms/{term_id}")
def delete_term(plan_id: str, term_id: str) -> dict:
    return plan_service.delete_term(plan_id, term_id)


@router.patch("/plans/{plan_id}/filters/{filter_id}")
def update_filter(plan_id: str, filter_id: str, payload: FilterPatch) -> dict:
    return plan_service.update_filter(plan_id, filter_id, payload)


@router.patch("/plans/{plan_id}/providers/{provider_row_id}")
def update_provider(plan_id: str, provider_row_id: str, payload: ProviderPatch) -> dict:
    return plan_service.update_provider(plan_id, provider_row_id, payload)


@router.post("/plans/{plan_id}/confirm")
def confirm_plan(plan_id: str, payload: ConfirmRequest) -> dict:
    return plan_service.confirm_plan(plan_id, payload)


@router.post("/plans/{plan_id}/cancel")
def cancel_plan(plan_id: str) -> dict:
    return plan_service.cancel_plan(plan_id)


@router.get("/plans/{plan_id}/audit")
def audit(plan_id: str, limit: int = Query(default=50, ge=1, le=200)) -> dict:
    return {"entries": plan_service.get_audit(plan_id, limit)}


@router.get("/plans/{plan_id}/runs")
def list_runs(plan_id: str) -> dict:
    return {"runs": plan_service.list_runs(plan_id)}


@router.post("/search-runs", status_code=201)
def create_run(payload: SearchRunCreate) -> dict:
    return plan_service.create_run(payload.plan_id)


@router.get("/runs/{run_id}")
def get_run(run_id: str) -> dict:
    return plan_service.get_run(run_id)
