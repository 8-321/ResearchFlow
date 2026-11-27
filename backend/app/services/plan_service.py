"""Plan persistence, parsing orchestration, audit log and the retrieval gate."""

from __future__ import annotations

import sqlite3
from typing import Any

from ..config import PARSE_RULE_VERSION
from ..db.sqlite import get_conn
from ..domain.plan_state import (
    DomainError,
    apply_edit,
    assert_can_cancel,
    assert_can_confirm,
    assert_can_parse,
    assert_can_run,
)
from ..models.plan import (
    ConfirmRequest,
    FilterPatch,
    PlanCreate,
    PlanPatch,
    ProviderPatch,
    StructuredInput,
    TermCreate,
    TermPatch,
)
from ..util import dumps, loads, new_id, now_iso, redact
from . import rules
from .query_compiler import compile_queries

PROVIDER_CATALOG = [
    {
        "name": "OpenAlex",
        "default": True,
        "capability": "跨学科元数据与主题检索，覆盖广，支持摘要检索与开放获取位置。",
        "limitation": "无 key 约 10 请求/秒；摘要需从 inverted index 还原；专利覆盖有限。",
    },
    {
        "name": "Crossref",
        "default": True,
        "capability": "DOI 权威元数据，适合按题名/作者/期刊核验与补全。",
        "limitation": "主题检索召回较弱；无独立综述类型；不支持语言过滤。",
    },
    {
        "name": "Semantic Scholar",
        "default": False,
        "capability": "语义相关性较强，提供引用与开放获取链接。",
        "limitation": "需 API key 才稳定；未配置时速率很低；中文覆盖有限。",
    },
    {
        "name": "CORE",
        "default": False,
        "capability": "聚合开放获取全文与元数据。",
        "limitation": "需 API key；元数据质量不一致；过滤语法待核验。",
    },
    {
        "name": "Unpaywall",
        "default": False,
        "capability": "按 DOI 查询合法开放获取全文位置。",
        "limitation": "不支持主题检索，只能用于 Phase 3 全文定位。",
    },
]

DEFAULT_PROVIDERS = [item["name"] for item in PROVIDER_CATALOG if item["default"]]

AUTHORIZATION = {
    "grants": ["执行当前 revision 的文献元数据检索"],
    "does_not_grant": [
        "下载全文 PDF",
        "上传 PDF 到云端或第三方",
        "写入 Zotero（条目、集合、批注）",
        "覆盖或修改本地文件",
        "翻译 PDF",
        "调用 127.0.0.1:8765 的本地翻译服务",
    ],
    "scope_note": "确认检索计划不等于授权任何下载、上传、写入 Zotero 或文件覆盖操作；这些操作需要单独的运行时授权。",
    "phase1_note": "Phase 1 未接入任何连接器；即使确认，也不会发起外部请求。",
}


def _split_authors(value: str) -> list[str]:
    return [item.strip() for item in value.replace("，", ",").replace("、", ",").split(",") if item.strip()]


def _date_scope(date_mode: str, start: int | None, end: int | None) -> dict:
    if date_mode == "unrestricted":
        return {"mode": "unrestricted", "start": None, "end": None, "preset": None, "display": "不限时间"}
    if date_mode == "custom":
        if start and end and start > end:
            start, end = end, start
        return {
            "mode": "custom",
            "start": start,
            "end": end,
            "preset": None,
            "display": f"{start or '不限'}–{end or '不限'} 年",
        }
    count = {"last_3": 3, "last_5": 5, "last_10": 10}[date_mode]
    current = rules.CURRENT_YEAR
    begin = current - count + 1
    return {
        "mode": "custom",
        "start": begin,
        "end": current,
        "preset": date_mode,
        "display": f"近{count}年（{begin}–{current}，含当年）",
    }


def _scope_from_structured(structured: StructuredInput) -> dict:
    providers = structured.providers or DEFAULT_PROVIDERS
    metrics_enabled = structured.metrics_mode == "enabled"
    metrics = {
        "mode": "enabled" if metrics_enabled else "disabled",
        "scheme": structured.metrics_scheme.strip(),
        "value": structured.metrics_value.strip(),
        "year": structured.metrics_year,
        "suggestion": False,
    }
    return {
        "date_range": _date_scope(structured.date_mode, structured.date_start, structured.date_end),
        "publication_types": {
            "mode": "custom" if structured.literature_types else "unrestricted",
            "selected": list(dict.fromkeys(structured.literature_types)),
            "match": "any",
        },
        "languages": {
            "mode": "custom" if structured.languages else "unrestricted",
            "selected": list(dict.fromkeys(structured.languages)),
        },
        "venue": {"mode": "custom" if structured.venue.strip() else "unrestricted", "selected": [structured.venue.strip()] if structured.venue.strip() else []},
        "metrics": metrics,
        "authors": {"mode": "custom" if _split_authors(structured.authors) else "unrestricted", "selected": _split_authors(structured.authors)},
        "dimensions": {
            "mode": "custom" if structured.dimensions else "unrestricted",
            "selected": list(dict.fromkeys(structured.dimensions)),
            "origin": "user_specified" if structured.dimensions else "unrestricted",
        },
        "fulltext_preference": structured.fulltext_preference,
        "purpose": structured.purpose,
        "providers": providers,
        "inclusion_criteria": [item.strip() for item in structured.inclusion_text.replace("\r", "").split("\n") if item.strip()],
        "exclusion_criteria": [item.strip() for item in structured.exclusion_text.replace("\r", "").split("\n") if item.strip()],
        "warnings": [],
        "structured_snapshot": structured.model_dump(),
    }


def _apply_parse_to_scope(scope: dict, structured: StructuredInput, result: rules.ParseResult) -> dict:
    merged = dict(scope)
    merged["date_range"] = result.date.as_dict()
    merged["publication_types"] = {
        "mode": "custom" if result.literature_types else "unrestricted",
        "selected": result.literature_types,
        "match": "any",
    }
    merged["languages"] = {
        "mode": "custom" if result.languages else "unrestricted",
        "selected": result.languages,
    }
    merged["venue"] = {
        "mode": "custom" if result.venue else "unrestricted",
        "selected": [result.venue] if result.venue else [],
    }
    merged["authors"] = {
        "mode": "custom" if _split_authors(result.authors) else "unrestricted",
        "selected": _split_authors(result.authors),
    }
    dimensions_origin = "user_specified" if structured.dimensions else "system_suggestion"
    merged["dimensions"] = {
        "mode": "custom" if result.dimensions else "unrestricted",
        "selected": result.dimensions,
        "origin": dimensions_origin if result.dimensions else "unrestricted",
    }
    metrics_enabled = structured.metrics_mode == "enabled"
    complete = bool(structured.metrics_scheme.strip() and structured.metrics_value.strip() and structured.metrics_year)
    merged["metrics"] = {
        "mode": "enabled" if metrics_enabled and complete else "disabled",
        "scheme": structured.metrics_scheme.strip(),
        "value": structured.metrics_value.strip(),
        "year": structured.metrics_year,
        "suggestion": bool(result.metrics_suggestion or (metrics_enabled and not complete)),
    }
    merged["fulltext_preference"] = result.fulltext_preference
    merged["purpose"] = result.purpose
    merged["providers"] = structured.providers or scope.get("providers") or DEFAULT_PROVIDERS
    merged["inclusion_criteria"] = result.inclusions
    merged["exclusion_criteria"] = result.exclusions
    merged["warnings"] = result.warnings
    merged["structured_snapshot"] = structured.model_dump()
    return merged


def _build_filters(scope: dict) -> list[dict]:
    filters: list[dict] = []
    date = scope.get("date_range") or {}
    if date.get("mode") == "custom":
        filters.append({
            "field": "date_range",
            "operator": "between",
            "value": {"start": date.get("start"), "end": date.get("end")},
            "origin": "user_specified",
            "restrictive": True,
            "enabled": True,
            "confirmed_by_user": True,
            "label": f"发表时间：{date.get('display')}",
            "rationale": "用户明确提出时间范围。",
        })
    types = (scope.get("publication_types") or {}).get("selected") or []
    if types:
        filters.append({
            "field": "publication_types",
            "operator": "in",
            "value": types,
            "origin": "user_specified",
            "restrictive": True,
            "enabled": True,
            "confirmed_by_user": True,
            "label": "文献类型：" + "、".join(rules.LITERATURE_LABELS.get(item, item) for item in types),
            "rationale": "用户明确提出的文献类型。",
        })
    languages = (scope.get("languages") or {}).get("selected") or []
    if languages:
        filters.append({
            "field": "languages",
            "operator": "in",
            "value": languages,
            "origin": "user_specified",
            "restrictive": True,
            "enabled": True,
            "confirmed_by_user": True,
            "label": "语言：" + "、".join(rules.LANGUAGE_LABELS.get(item, item) for item in languages),
            "rationale": "用户明确提出的语言范围。",
        })
    venue = (scope.get("venue") or {}).get("selected") or []
    if venue:
        filters.append({
            "field": "venue",
            "operator": "in",
            "value": venue,
            "origin": "user_specified",
            "restrictive": True,
            "enabled": True,
            "confirmed_by_user": True,
            "label": "期刊/出版物：" + "、".join(venue),
            "rationale": "用户明确指定期刊；未指定时不限制。",
        })
    metrics = scope.get("metrics") or {}
    if metrics.get("mode") == "enabled":
        filters.append({
            "field": "journal_metrics",
            "operator": "gte",
            "value": {"scheme": metrics.get("scheme"), "value": metrics.get("value"), "year": metrics.get("year")},
            "origin": "user_specified",
            "restrictive": True,
            "enabled": True,
            "confirmed_by_user": True,
            "label": f"期刊指标：{metrics.get('scheme')} {metrics.get('value')}（{metrics.get('year')}）",
            "rationale": "用户启用；必须记录指标体系、年份与可核验来源。",
        })
    elif metrics.get("suggestion"):
        filters.append({
            "field": "journal_metrics",
            "operator": "gte",
            "value": None,
            "origin": "system_suggestion",
            "restrictive": True,
            "enabled": False,
            "confirmed_by_user": False,
            "label": "期刊指标（建议，待确认）",
            "rationale": "用户提到期刊质量，但未提供指标体系、年份和阈值；默认关闭，不构成排除。",
        })
    authors = (scope.get("authors") or {}).get("selected") or []
    if authors:
        filters.append({
            "field": "authors",
            "operator": "in",
            "value": authors,
            "origin": "user_specified",
            "restrictive": True,
            "enabled": True,
            "confirmed_by_user": True,
            "label": "作者/团队：" + "、".join(authors),
            "rationale": "用户明确指定；同名作者需在后续阶段消歧。",
        })
    return filters


def _build_assumptions(scope: dict) -> list[dict]:
    rows: list[dict] = []
    date = scope.get("date_range") or {}
    types = (scope.get("publication_types") or {}).get("selected") or []
    languages = (scope.get("languages") or {}).get("selected") or []
    venue = (scope.get("venue") or {}).get("selected") or []
    metrics = scope.get("metrics") or {}
    authors = (scope.get("authors") or {}).get("selected") or []
    dimensions = scope.get("dimensions") or {}
    exclusions = scope.get("exclusion_criteria") or []
    entries = [
        ("date_range", "时间范围", date.get("display") if date.get("mode") == "custom" else "不限时间", "未指定时不限制年份；不得默认近五年。", bool(date.get("mode") == "custom"), date.get("display") if date.get("mode") == "custom" else None),
        ("publication_types", "文献类型", "全部类型" if not types else "、".join(rules.LITERATURE_LABELS.get(item, item) for item in types), "未选择时不排除任何类型。", bool(types), "、".join(types) if types else None),
        ("languages", "语言", "不限" if not languages else "、".join(rules.LANGUAGE_LABELS.get(item, item) for item in languages), "未指定语言时不得默认只检索英文。", bool(languages), "、".join(languages) if languages else None),
        ("venue", "期刊/出版物", "不限" if not venue else "、".join(venue), "未指定期刊时不限制；期刊指标只用于排序建议。", bool(venue), "、".join(venue) if venue else None),
        ("journal_metrics", "期刊指标", "不启用" if metrics.get("mode") != "enabled" else "已启用", "默认不启用；必须有指标体系、年份和可核验来源。", False, None),
        ("authors", "作者/团队", "不限" if not authors else "、".join(authors), "未指定时不限制；同名作者不得自动合并。", bool(authors), "、".join(authors) if authors else None),
        ("dimensions", "关注维度", "不限" if not dimensions.get("selected") else "、".join(dimensions.get("selected") or []), "关注维度用于结果组织与阅读重点，不编译为来源过滤器。", False, None),
        ("fulltext", "全文获取偏好", {"unrestricted": "不限", "oa_preferred": "优先开放获取", "oa_only_legal": "仅查找合法开放获取全文"}.get(scope.get("fulltext_preference"), "不限"), "全文可得性不删除检索结果，只影响后续获取顺序。", False, None),
        ("exclusions", "排除条件", "无" if not exclusions else "、".join(exclusions), "未指定时排除列表为空；系统推断的排除项必须关闭并单独列出。", bool(exclusions), "、".join(exclusions) if exclusions else None),
        ("purpose", "检索目的", rules.PURPOSE_LABELS.get(scope.get("purpose"), "常规领域调研"), "只影响结果组织和报告模板，不增加排除条件。", False, None),
    ]
    for field, label, value, rationale, restrictive, choice in entries:
        rows.append({
            "field": field,
            "default_label": label,
            "default_value": value,
            "rationale": rationale,
            "restrictive": restrictive,
            "user_choice": choice,
        })
    return rows


def _coverage_gaps(providers: list[dict], scope: dict) -> list[str]:
    gaps: list[str] = ["Phase 1 未执行任何检索，以下为来源能力说明，不代表实际结果数量。"]
    enabled = {item["provider_name"] for item in providers if item.get("enabled")}
    languages = (scope.get("languages") or {}).get("selected") or []
    if "zh" in languages:
        gaps.append("OpenAlex/Crossref 对中文期刊覆盖不完整；CNKI/万方/维普未接入。")
    if "Semantic Scholar" not in enabled:
        gaps.append("Semantic Scholar 未启用：需 API key，未配置时速率很低。")
    if "CORE" not in enabled:
        gaps.append("CORE 未启用：需 API key；开放获取全文覆盖未验证。")
    gaps.append("专利与学位论文的覆盖取决于来源，当前未做实测。")
    gaps.append("排除条件尚未编译为来源语法；Phase 2 必须逐来源核验 NOT/后置过滤。")
    return gaps


def _derive_question(topic: str, object_text: str, types: list[str], dimensions: list[str]) -> str:
    focus = "、".join(rules.LITERATURE_LABELS.get(item, item) for item in types) or "代表性文献"
    obj = f"，以{object_text}为研究对象" if object_text else ""
    dims = f"，重点关注{'、'.join(dimensions)}" if dimensions else ""
    return f"围绕“{topic}”{obj}，系统梳理{focus}{dims}，识别主要结论、证据强度与研究缺口。"


def _audit(conn: sqlite3.Connection, action: str, target: str, before: Any, after: Any) -> None:
    conn.execute(
        "INSERT INTO audit_log(action_id, actor, action, target, before_json, after_json, timestamp) VALUES(?,?,?,?,?,?,?)",
        (new_id("aud"), "local_user", action, target, dumps(redact(before)), dumps(redact(after)), now_iso()),
    )


def _plan_snapshot(row: sqlite3.Row) -> dict:
    return {
        "plan_id": row["plan_id"],
        "status": row["status"],
        "plan_revision": row["plan_revision"],
        "confirmed_at": row["confirmed_at"],
        "topic": row["topic"],
    }


def _get_row(conn: sqlite3.Connection, plan_id: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM search_plans WHERE plan_id = ?", (plan_id,)).fetchone()
    if row is None:
        raise DomainError("plan_not_found", "检索计划不存在。", 404)
    return row


def _replace_conditions(conn: sqlite3.Connection, plan_id: str, scope: dict) -> None:
    conn.execute("DELETE FROM search_plan_filters WHERE plan_id = ?", (plan_id,))
    for index, item in enumerate(_build_filters(scope)):
        conn.execute(
            "INSERT INTO search_plan_filters(filter_id, plan_id, field, operator, value_json, origin, restrictive, enabled, confirmed_by_user, label, rationale, sort_order)"
            " VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                new_id("flt"), plan_id, item["field"], item["operator"], dumps(item["value"]), item["origin"],
                int(item["restrictive"]), int(item["enabled"]), int(item["confirmed_by_user"]),
                item["label"], item["rationale"], index,
            ),
        )
    conn.execute("DELETE FROM search_plan_assumptions WHERE plan_id = ?", (plan_id,))
    for index, item in enumerate(_build_assumptions(scope)):
        conn.execute(
            "INSERT INTO search_plan_assumptions(assumption_id, plan_id, field, default_label, default_value, rationale, restrictive, user_choice, sort_order)"
            " VALUES(?,?,?,?,?,?,?,?,?)",
            (
                new_id("asm"), plan_id, item["field"], item["default_label"], item["default_value"],
                item["rationale"], int(item["restrictive"]), item["user_choice"], index,
            ),
        )


def _replace_terms(conn: sqlite3.Connection, plan_id: str, terms: list[dict]) -> None:
    conn.execute("DELETE FROM search_plan_terms WHERE plan_id = ?", (plan_id,))
    for index, item in enumerate(terms):
        conn.execute(
            "INSERT INTO search_plan_terms(term_id, plan_id, concept_group, term, language, origin, evidence, enabled, sort_order)"
            " VALUES(?,?,?,?,?,?,?,?,?)",
            (new_id("trm"), plan_id, item["concept_group"], item["term"], item["language"], item["origin"], item["evidence"], int(item["enabled"]), index),
        )


def _replace_providers(conn: sqlite3.Connection, plan_id: str, names: list[str]) -> None:
    conn.execute("DELETE FROM search_plan_providers WHERE plan_id = ?", (plan_id,))
    ordered = [item for item in PROVIDER_CATALOG if item["name"] in names]
    for index, item in enumerate(ordered):
        conn.execute(
            "INSERT INTO search_plan_providers(provider_row_id, plan_id, provider_name, enabled, capability_note, limitation_note, execution_mode, sort_order)"
            " VALUES(?,?,?,?,?,?,?,?)",
            (new_id("prv"), plan_id, item["name"], 1, item["capability"], item["limitation"], "disabled_in_phase1", index),
        )


def create_plan(payload: PlanCreate) -> dict:
    scope = _scope_from_structured(payload.structured)
    plan_id = new_id("pln")
    timestamp = now_iso()
    topic = payload.structured.topic.strip()
    question = _derive_question(topic, payload.structured.object.strip(), payload.structured.literature_types, payload.structured.dimensions) if topic else ""
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        try:
            conn.execute(
                "INSERT INTO search_plans(plan_id, user_request_original, research_question, topic, object, dimensions_json, scope_json,"
                " inclusion_json, exclusion_json, sort_json, notes, status, plan_revision, created_at, updated_at)"
                " VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    plan_id, payload.user_request_original, question, topic, payload.structured.object.strip(),
                    dumps(payload.structured.dimensions), dumps(scope), dumps(scope["inclusion_criteria"]),
                    dumps(scope["exclusion_criteria"]), dumps([]), payload.structured.notes, "draft", 1, timestamp, timestamp,
                ),
            )
            _replace_conditions(conn, plan_id, scope)
            _replace_providers(conn, plan_id, scope["providers"])
            _audit(conn, "plan.create", plan_id, {}, {"status": "draft", "template_id": payload.template_id})
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
    return get_plan(plan_id)


def parse_plan(plan_id: str, structured: StructuredInput | None = None) -> dict:
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        try:
            row = _get_row(conn, plan_id)
            assert_can_parse(row["status"])
            scope = loads(row["scope_json"], {}) or {}
            snapshot = structured or StructuredInput(**loads(scope.get("structured_snapshot"), {}))
            result = rules.parse_request(row["user_request_original"], snapshot.model_dump())
            scope = _apply_parse_to_scope(scope, snapshot, result)
            question = _derive_question(result.topic, result.object, result.literature_types, snapshot.dimensions)
            revision = row["plan_revision"] + (1 if row["parse_engine"] else 0)
            status = "preview_ready"
            timestamp = now_iso()
            conn.execute(
                "UPDATE search_plans SET research_question=?, topic=?, object=?, dimensions_json=?, scope_json=?, inclusion_json=?,"
                " exclusion_json=?, status=?, plan_revision=?, confirmed_at=NULL, confirmed_revision=NULL,"
                " parse_engine=?, parse_rule_version=?, updated_at=? WHERE plan_id=?",
                (
                    question, result.topic, result.object, dumps(result.dimensions), dumps(scope),
                    dumps(result.inclusions), dumps(result.exclusions), status, revision,
                    "deterministic_rules", PARSE_RULE_VERSION, timestamp, plan_id,
                ),
            )
            _replace_terms(conn, plan_id, result.terms)
            _replace_conditions(conn, plan_id, scope)
            _replace_providers(conn, plan_id, scope["providers"])
            _audit(conn, "plan.parse", plan_id, _plan_snapshot(row), {"status": status, "plan_revision": revision, "warnings": result.warnings})
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
    return get_plan(plan_id)


def get_plan(plan_id: str) -> dict:
    with get_conn() as conn:
        row = _get_row(conn, plan_id)
        terms = [dict(item) for item in conn.execute("SELECT * FROM search_plan_terms WHERE plan_id=? ORDER BY sort_order", (plan_id,))]
        filters = [dict(item) for item in conn.execute("SELECT * FROM search_plan_filters WHERE plan_id=? ORDER BY sort_order", (plan_id,))]
        assumptions = [dict(item) for item in conn.execute("SELECT * FROM search_plan_assumptions WHERE plan_id=? ORDER BY sort_order", (plan_id,))]
        providers = [dict(item) for item in conn.execute("SELECT * FROM search_plan_providers WHERE plan_id=? ORDER BY sort_order", (plan_id,))]
    scope = loads(row["scope_json"], {}) or {}
    for term in terms:
        term["enabled"] = bool(term["enabled"])
    for item in filters:
        item["value"] = loads(item["value_json"], None)
        item["restrictive"] = bool(item["restrictive"])
        item["enabled"] = bool(item["enabled"])
        item["confirmed_by_user"] = bool(item["confirmed_by_user"])
    for item in assumptions:
        item["restrictive"] = bool(item["restrictive"])
    for item in providers:
        item["enabled"] = bool(item["enabled"])
    previews = compile_queries(terms, scope, providers)
    return {
        "schema_version": "1.0",
        "plan_id": row["plan_id"],
        "status": row["status"],
        "plan_revision": row["plan_revision"],
        "confirmed_at": row["confirmed_at"],
        "confirmed_revision": row["confirmed_revision"],
        "requires_user_confirmation": row["status"] != "confirmed",
        "user_request_original": row["user_request_original"],
        "research_question": row["research_question"],
        "topic": row["topic"],
        "object": row["object"],
        "dimensions": loads(row["dimensions_json"], []),
        "scope": scope,
        "terms": terms,
        "filters": filters,
        "assumptions": assumptions,
        "providers": providers,
        "inclusion_criteria": loads(row["inclusion_json"], []),
        "exclusion_criteria": loads(row["exclusion_json"], []),
        "sort_rules": loads(row["sort_json"], []),
        "query_previews": previews,
        "coverage_gaps": _coverage_gaps(providers, scope),
        "warnings": scope.get("warnings") or [],
        "notes": row["notes"],
        "parse_engine": row["parse_engine"],
        "parse_rule_version": row["parse_rule_version"],
        "authorization": AUTHORIZATION,
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def list_plans(limit: int = 20) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT plan_id, status, plan_revision, topic, research_question, user_request_original, confirmed_at, created_at, updated_at"
            " FROM search_plans ORDER BY updated_at DESC LIMIT ?", (limit,)
        ).fetchall()
    return [dict(row) for row in rows]


def _invalidate(conn: sqlite3.Connection, row: sqlite3.Row, action: str, before: Any, after: Any) -> None:
    outcome = apply_edit(row["status"], bool(row["parse_engine"]), True)
    revision = row["plan_revision"] + outcome.revision_delta
    conn.execute(
        "UPDATE search_plans SET status=?, plan_revision=?, confirmed_at=NULL, confirmed_revision=NULL, updated_at=? WHERE plan_id=?",
        (outcome.new_status, revision, now_iso(), row["plan_id"]),
    )
    _audit(conn, action, row["plan_id"], before, {**after, "status": outcome.new_status, "plan_revision": revision})


def update_plan(plan_id: str, patch: PlanPatch) -> dict:
    data = patch.model_dump(exclude_unset=True)
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        try:
            row = _get_row(conn, plan_id)
            restrictive = any(key not in {"notes"} for key in data)
            scope = loads(row["scope_json"], {}) or {}
            fields: list[str] = []
            values: list[Any] = []
            if "notes" in data and data["notes"] is not None:
                fields.append("notes=?")
                values.append(data["notes"])
            if "research_question" in data and data["research_question"] is not None:
                fields.append("research_question=?")
                values.append(data["research_question"])
            if "topic" in data and data["topic"] is not None:
                fields.append("topic=?")
                values.append(data["topic"])
            if "object" in data and data["object"] is not None:
                fields.append("object=?")
                values.append(data["object"])
            if data.get("scope"):
                for key, value in data["scope"].items():
                    scope[key] = value
                fields.append("scope_json=?")
                values.append(dumps(scope))
            if data.get("inclusion_criteria") is not None:
                fields.append("inclusion_json=?")
                values.append(dumps(data["inclusion_criteria"]))
                scope["inclusion_criteria"] = data["inclusion_criteria"]
            if data.get("exclusion_criteria") is not None:
                fields.append("exclusion_json=?")
                values.append(dumps(data["exclusion_criteria"]))
                scope["exclusion_criteria"] = data["exclusion_criteria"]
            if not fields:
                return get_plan(plan_id)
            fields.append("updated_at=?")
            values.append(now_iso())
            values.append(plan_id)
            conn.execute(f"UPDATE search_plans SET {', '.join(fields)} WHERE plan_id=?", values)
            if data.get("scope") or "inclusion_criteria" in data or "exclusion_criteria" in data:
                _replace_conditions(conn, plan_id, scope)
            before = _plan_snapshot(row)
            if restrictive:
                _invalidate(conn, row, "plan.edit", before, {"fields": sorted(data.keys())})
            else:
                _audit(conn, "plan.edit_notes", plan_id, before, {"fields": ["notes"]})
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
    return get_plan(plan_id)


def _all_terms(conn: sqlite3.Connection, plan_id: str) -> list[dict]:
    rows = conn.execute("SELECT * FROM search_plan_terms WHERE plan_id=? ORDER BY sort_order", (plan_id,)).fetchall()
    return [
        {
            "concept_group": row["concept_group"], "term": row["term"], "language": row["language"],
            "origin": row["origin"], "evidence": row["evidence"], "enabled": bool(row["enabled"]),
        }
        for row in rows
    ]


def add_term(plan_id: str, payload: TermCreate) -> dict:
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        try:
            row = _get_row(conn, plan_id)
            entry = payload.model_dump()
            entry["evidence"] = "用户手动添加"
            entry["enabled"] = True
            _replace_terms(conn, plan_id, _all_terms(conn, plan_id) + [entry])
            _invalidate(conn, row, "plan.term_add", _plan_snapshot(row), {"term": entry["term"]})
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
    return get_plan(plan_id)


def update_term(plan_id: str, term_id: str, patch: TermPatch) -> dict:
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        try:
            row = _get_row(conn, plan_id)
            term = conn.execute("SELECT * FROM search_plan_terms WHERE plan_id=? AND term_id=?", (plan_id, term_id)).fetchone()
            if term is None:
                raise DomainError("term_not_found", "术语不存在。", 404)
            data = patch.model_dump(exclude_unset=True)
            if "term" in data and data["term"] is not None:
                conn.execute("UPDATE search_plan_terms SET term=? WHERE term_id=?", (data["term"], term_id))
            if "enabled" in data and data["enabled"] is not None:
                conn.execute("UPDATE search_plan_terms SET enabled=? WHERE term_id=?", (int(data["enabled"]), term_id))
            _invalidate(conn, row, "plan.term_edit", _plan_snapshot(row), {"term_id": term_id, **data})
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
    return get_plan(plan_id)


def delete_term(plan_id: str, term_id: str) -> dict:
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        try:
            row = _get_row(conn, plan_id)
            term = conn.execute("SELECT term FROM search_plan_terms WHERE plan_id=? AND term_id=?", (plan_id, term_id)).fetchone()
            if term is None:
                raise DomainError("term_not_found", "术语不存在。", 404)
            conn.execute("DELETE FROM search_plan_terms WHERE term_id=?", (term_id,))
            _invalidate(conn, row, "plan.term_remove", _plan_snapshot(row), {"removed": term["term"]})
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
    return get_plan(plan_id)


def update_filter(plan_id: str, filter_id: str, patch: FilterPatch) -> dict:
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        try:
            row = _get_row(conn, plan_id)
            item = conn.execute("SELECT * FROM search_plan_filters WHERE plan_id=? AND filter_id=?", (plan_id, filter_id)).fetchone()
            if item is None:
                raise DomainError("filter_not_found", "过滤条件不存在。", 404)
            data = patch.model_dump(exclude_unset=True)
            if "enabled" in data and data["enabled"] is not None:
                conn.execute("UPDATE search_plan_filters SET enabled=?, confirmed_by_user=? WHERE filter_id=?", (int(data["enabled"]), int(data["enabled"]), filter_id))
            if "value" in data and data["value"] is not None:
                conn.execute("UPDATE search_plan_filters SET value_json=? WHERE filter_id=?", (dumps(data["value"]), filter_id))
            _invalidate(conn, row, "plan.filter_edit", _plan_snapshot(row), {"filter_id": filter_id, **data})
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
    return get_plan(plan_id)


def update_provider(plan_id: str, provider_row_id: str, patch: ProviderPatch) -> dict:
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        try:
            row = _get_row(conn, plan_id)
            item = conn.execute("SELECT * FROM search_plan_providers WHERE plan_id=? AND provider_row_id=?", (plan_id, provider_row_id)).fetchone()
            if item is None:
                raise DomainError("provider_not_found", "来源不存在。", 404)
            conn.execute("UPDATE search_plan_providers SET enabled=? WHERE provider_row_id=?", (int(patch.enabled), provider_row_id))
            scope = loads(row["scope_json"], {}) or {}
            enabled = [row2["provider_name"] for row2 in conn.execute("SELECT provider_name FROM search_plan_providers WHERE plan_id=? AND enabled=1", (plan_id,))]
            scope["providers"] = enabled
            conn.execute("UPDATE search_plans SET scope_json=? WHERE plan_id=?", (dumps(scope), plan_id))
            _invalidate(conn, row, "plan.provider_edit", _plan_snapshot(row), {"provider": item["provider_name"], "enabled": patch.enabled})
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
    return get_plan(plan_id)


def confirm_plan(plan_id: str, payload: ConfirmRequest) -> dict:
    if not payload.confirmed_by_user or not payload.acknowledged_scope:
        raise DomainError("confirmation_incomplete", "必须明确勾选“我确认本次检索计划”并知悉授权范围。", 422)
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        try:
            row = _get_row(conn, plan_id)
            assert_can_confirm(row["status"])
            timestamp = now_iso()
            conn.execute(
                "UPDATE search_plans SET status='confirmed', confirmed_at=?, confirmed_revision=?, updated_at=? WHERE plan_id=?",
                (timestamp, row["plan_revision"], timestamp, plan_id),
            )
            _audit(conn, "plan.confirm", plan_id, _plan_snapshot(row), {"status": "confirmed", "confirmed_revision": row["plan_revision"]})
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
    return get_plan(plan_id)


def cancel_plan(plan_id: str) -> dict:
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        try:
            row = _get_row(conn, plan_id)
            assert_can_cancel(row["status"])
            conn.execute("UPDATE search_plans SET status='cancelled', updated_at=? WHERE plan_id=?", (now_iso(), plan_id))
            _audit(conn, "plan.cancel", plan_id, _plan_snapshot(row), {"status": "cancelled"})
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
    return get_plan(plan_id)


def create_run(plan_id: str) -> dict:
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        try:
            row = _get_row(conn, plan_id)
            assert_can_run(row["status"], row["confirmed_at"], row["confirmed_revision"], row["plan_revision"])
            existing = conn.execute(
                "SELECT run_id FROM search_runs WHERE plan_id=? AND status IN ('queued','running')", (plan_id,)
            ).fetchone()
            if existing is not None:
                raise DomainError(
                    "run_already_exists",
                    "该计划已有排队中的检索任务；Phase 1 不执行连接器，请创建新计划或等待 Phase 2。",
                    409,
                )
            run_id = new_id("run")
            timestamp = now_iso()
            note = "Phase 1：连接器未启用，未发起任何外部请求；Phase 2 接入后由任务队列执行。"
            conn.execute(
                "INSERT INTO search_runs(run_id, plan_id, plan_revision, confirmed_at, status, execution_mode, connector_calls, note, created_at)"
                " VALUES(?,?,?,?,?,?,?,?,?)",
                (run_id, plan_id, row["plan_revision"], row["confirmed_at"], "queued", "disabled_in_phase1", 0, note, timestamp),
            )
            conn.execute(
                "INSERT INTO jobs(job_id, run_id, type, input_json, status, started_at, ended_at) VALUES(?,?,?,?,?,?,?)",
                (new_id("job"), run_id, "connector_execution", dumps({"plan_id": plan_id}), "blocked_in_phase1", timestamp, timestamp),
            )
            _audit(conn, "run.create", run_id, {}, {"plan_id": plan_id, "plan_revision": row["plan_revision"], "connector_calls": 0, "plan_status_unchanged": row["status"]})
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
    return get_run(run_id)


def get_run(run_id: str) -> dict:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM search_runs WHERE run_id=?", (run_id,)).fetchone()
    if row is None:
        raise DomainError("run_not_found", "检索任务不存在。", 404)
    return dict(row)


def get_audit(plan_id: str, limit: int = 50) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT action_id, actor, action, target, before_json, after_json, timestamp FROM audit_log WHERE target=? ORDER BY timestamp DESC, rowid DESC LIMIT ?",
            (plan_id, limit),
        ).fetchall()
    return [
        {
            "action_id": row["action_id"], "actor": row["actor"], "action": row["action"], "target": row["target"],
            "before": loads(row["before_json"], {}), "after": loads(row["after_json"], {}), "timestamp": row["timestamp"],
        }
        for row in rows
    ]


def list_runs(plan_id: str, limit: int = 20) -> list[dict]:
    with get_conn() as conn:
        _get_row(conn, plan_id)
        rows = conn.execute(
            "SELECT * FROM search_runs WHERE plan_id=? ORDER BY created_at DESC LIMIT ?", (plan_id, limit)
        ).fetchall()
    return [dict(row) for row in rows]
