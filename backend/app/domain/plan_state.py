"""Plan state machine and the hard "no confirmation, no retrieval" gate."""

from __future__ import annotations

from dataclasses import dataclass

RESTRICTIVE_PATCH_FIELDS = {
    "research_question",
    "topic",
    "object",
    "scope",
    "inclusion_criteria",
    "exclusion_criteria",
}

NON_RESTRICTIVE_PATCH_FIELDS = {"notes"}

FINAL_STATUSES = {"completed", "failed", "cancelled"}


class DomainError(Exception):
    def __init__(self, code: str, message: str, http_status: int = 409):
        super().__init__(message)
        self.code = code
        self.message = message
        self.http_status = http_status


@dataclass
class EditOutcome:
    new_status: str
    invalidated: bool
    revision_delta: int


def apply_edit(current_status: str, parsed: bool, restrictive: bool) -> EditOutcome:
    if not restrictive:
        return EditOutcome(current_status, False, 0)
    if current_status == "draft" and not parsed:
        return EditOutcome("draft", False, 1)
    invalidated = current_status in {"confirmed", "running", "completed", "failed", "cancelled", "preview_ready"}
    return EditOutcome("preview_ready", invalidated, 1)


def assert_can_parse(status: str) -> None:
    if status == "running":
        raise DomainError("plan_running", "检索任务执行中，不能重新解析计划。", 409)


def assert_can_confirm(status: str) -> None:
    if status == "running":
        raise DomainError("plan_running", "计划正在执行，不能重复确认。", 409)
    if status != "preview_ready":
        raise DomainError(
            "not_confirmable",
            f"只有 preview_ready 状态的计划可以确认，当前为 {status}。",
            409,
        )


def assert_can_run(status: str, confirmed_at: str | None, confirmed_revision: int | None, revision: int) -> None:
    if status != "confirmed" or not confirmed_at:
        raise DomainError(
            "plan_not_confirmed",
            "计划尚未确认。未确认的计划不得调用任何检索连接器。",
            409,
        )
    if confirmed_revision is None or confirmed_revision != revision:
        raise DomainError(
            "confirmation_stale",
            "计划在确认后被修改，原确认已失效，必须重新确认。",
            409,
        )


def assert_can_cancel(status: str) -> None:
    if status in {"completed", "cancelled"}:
        raise DomainError("not_cancellable", f"状态 {status} 不能取消。", 409)
