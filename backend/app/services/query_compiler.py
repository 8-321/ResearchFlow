"""Compile a confirmed-scope plan into per-provider query previews.

Phase 1 only renders strings. No HTTP request is made. Anything the provider does
not support is stated as a limitation instead of being silently dropped.
"""

from __future__ import annotations

from .rules import LITERATURE_LABELS

OPENALEX_TYPE = {
    "review": "review",
    "systematic_review": "review",
    "meta_analysis": "review",
    "research_article": "article",
    "methods_paper": "article",
    "conference_paper": "proceedings-article",
    "thesis": "dissertation",
    "patent": "other",
}

CROSSREF_TYPE = {
    "review": "journal-article",
    "systematic_review": "journal-article",
    "meta_analysis": "journal-article",
    "research_article": "journal-article",
    "methods_paper": "journal-article",
    "conference_paper": "proceedings-article",
    "thesis": "dissertation",
}

S2_TYPE = {
    "review": "Review",
    "systematic_review": "Review",
    "meta_analysis": "Review",
    "research_article": "JournalArticle",
    "methods_paper": "JournalArticle",
    "conference_paper": "Conference",
}


def _quote(term: str) -> str:
    return '"' + term.replace('"', '\\"') + '"'


def group_terms(terms: list[dict]) -> list[tuple[str, list[str]]]:
    groups: dict[str, list[str]] = {}
    for term in terms:
        if not term.get("enabled"):
            continue
        groups.setdefault(term["concept_group"], []).append(term["term"])
    return [(group, values) for group, values in groups.items() if values]


def _boolean(groups: list[tuple[str, list[str]]]) -> str:
    parts = []
    for _, values in groups:
        parts.append("(" + " OR ".join(_quote(value) for value in values) + ")")
    return " AND ".join(parts)


def _date_parts(scope: dict) -> tuple[str | None, str | None, str | None]:
    date = scope.get("date_range") or {}
    if date.get("mode") != "custom":
        return None, None, None
    start = date.get("start")
    end = date.get("end")
    start_text = f"{start}-01-01" if start else None
    end_text = f"{end}-12-31" if end else None
    human = f"{start or '不限'}–{end or '不限'}"
    return start_text, end_text, human


def compile_queries(terms: list[dict], scope: dict, providers: list[dict]) -> list[dict]:
    groups = group_terms(terms)
    boolean = _boolean(groups)
    start_date, end_date, human_date = _date_parts(scope)
    types = (scope.get("publication_types") or {}).get("selected") or []
    languages = (scope.get("languages") or {}).get("selected") or []
    venue = (scope.get("venue") or {}).get("selected") or []
    authors = (scope.get("authors") or {}).get("selected") or []
    exclusions = scope.get("exclusion_criteria") or []
    previews: list[dict] = []

    enabled_names = {p["provider_name"] for p in providers if p.get("enabled")}
    if not groups:
        boolean = ""

    if "OpenAlex" in enabled_names:
        filters: list[str] = []
        if start_date:
            filters.append(f"from_publication_date:{start_date}")
        if end_date:
            filters.append(f"to_publication_date:{end_date}")
        for item in types:
            mapped = OPENALEX_TYPE.get(item)
            if mapped:
                filters.append(f"type:{mapped}")
        openalex_languages = [code for code in languages if code in {"zh", "en"}]
        if openalex_languages:
            filters.append("language:" + "|".join(openalex_languages))
        if authors:
            filters.append("raw_author_name.search:" + authors[0])
        limitations = [
            "OpenAlex 的主题检索使用 title_and_abstract.search；未索引全文。",
            "期刊名需先解析为 source ID，本阶段不生成未经核验的期刊过滤参数。",
        ]
        if "other" in languages:
            limitations.append("OpenAlex 不接受“其他语言”的单一代码；该条件需在客户端后置核验。")
        if len(authors) > 1:
            limitations.append("仅首位作者进入检索式；其余作者需在结果阶段后置核验。")
        if types and any(item not in OPENALEX_TYPE for item in types):
            limitations.append("部分文献类型（如专利）在 OpenAlex 覆盖有限。")
        if exclusions:
            limitations.append("排除条件未编译为 OpenAlex 语法，Phase 2 需核验后再实现。")
        previews.append({
            "provider": "OpenAlex",
            "applicable": True,
            "query": "search=" + boolean + ("&filter=" + ",".join(filters) if filters else ""),
            "field_syntax_note": "title_and_abstract.search 支持布尔与引号短语；filter 以逗号分隔，多个 type 为 OR。",
            "limitations": limitations,
        })

    if "Crossref" in enabled_names:
        filters = []
        if start_date:
            filters.append(f"from-pub-date:{start_date}")
        if end_date:
            filters.append(f"until-pub-date:{end_date}")
        mapped_types = []
        for item in types:
            mapped = CROSSREF_TYPE.get(item)
            if mapped and mapped not in mapped_types:
                mapped_types.append(mapped)
        for mapped in mapped_types:
            filters.append(f"type:{mapped}")
        query = boolean
        if venue:
            query += "&query.container-title=" + _quote(venue[0])
        if authors:
            query += "&query.author=" + _quote(authors[0])
        limitations = [
            "Crossref 无独立的“综述”类型，综述识别依赖标题/摘要与后续筛选。",
            "Crossref 不支持语言过滤参数；语言条件只能在客户端后置核验。",
        ]
        if exclusions:
            limitations.append("排除条件未编译为 Crossref 语法（不支持 NOT filter）。")
        previews.append({
            "provider": "Crossref",
            "applicable": True,
            "query": "query.bibliographic=" + query + ("&filter=" + ",".join(filters) if filters else ""),
            "field_syntax_note": "query.bibliographic 支持短语；filter 以逗号分隔，多值为 OR。",
            "limitations": limitations,
        })

    if "Semantic Scholar" in enabled_names:
        params = []
        if start_date or end_date:
            year_start = start_date[:4] if start_date else ""
            year_end = end_date[:4] if end_date else ""
            params.append(f"year={year_start}-{year_end}")
        s2_types = []
        for item in types:
            mapped = S2_TYPE.get(item)
            if mapped and mapped not in s2_types:
                s2_types.append(mapped)
        if s2_types:
            params.append("publicationTypes=" + ",".join(s2_types))
        limitations = [
            "Semantic Scholar 对中文文献覆盖有限，且未配置 API key 时速率较低。",
            "不支持语言过滤参数。",
        ]
        previews.append({
            "provider": "Semantic Scholar",
            "applicable": True,
            "query": "query=" + boolean + ("&" + "&".join(params) if params else ""),
            "field_syntax_note": "Graph API /paper/search；year 使用起止年份，publicationTypes 为逗号分隔。",
            "limitations": limitations,
        })

    if "CORE" in enabled_names:
        limitations = [
            "CORE v3 的年份/类型过滤参数需在 Phase 2 用官方文档与实测响应核验。",
            "未配置 API key 时配额很低；本阶段不生成未核验的 filter 参数。",
        ]
        previews.append({
            "provider": "CORE",
            "applicable": True,
            "query": "q=" + boolean,
            "field_syntax_note": "CORE v3 /search/works，q 支持布尔表达式。",
            "limitations": limitations,
        })

    if "Unpaywall" in enabled_names:
        previews.append({
            "provider": "Unpaywall",
            "applicable": False,
            "query": "不适用：Unpaywall 仅按 DOI 查询开放获取位置，不支持主题检索。",
            "field_syntax_note": "需已有 DOI；用于 Phase 3 全文定位。",
            "limitations": ["不能作为主题发现来源；不生成检索式。"],
        })

    for preview in previews:
        preview["not_executed"] = True
    return previews


def scope_summary(scope: dict) -> list[dict]:
    date = scope.get("date_range") or {}
    types = (scope.get("publication_types") or {}).get("selected") or []
    languages = (scope.get("languages") or {}).get("selected") or []
    venue = (scope.get("venue") or {}).get("selected") or []
    metrics = scope.get("metrics") or {}
    authors = (scope.get("authors") or {}).get("selected") or []
    return [
        {"field": "date_range", "value": date.get("display") or "不限时间", "state": "user_specified" if date.get("mode") == "custom" else "unrestricted"},
        {"field": "publication_types", "value": "、".join(LITERATURE_LABELS.get(item, item) for item in types) if types else "全部类型", "state": "user_specified" if types else "unrestricted"},
        {"field": "languages", "value": "、".join({"zh": "中文", "en": "英文", "other": "其他语言"}.get(item, item) for item in languages) if languages else "不限", "state": "user_specified" if languages else "unrestricted"},
        {"field": "venue", "value": "、".join(venue) if venue else "不限", "state": "user_specified" if venue else "unrestricted"},
        {"field": "metrics", "value": f"{metrics.get('scheme')} {metrics.get('value')} ({metrics.get('year')})" if metrics.get("mode") == "enabled" else "不启用", "state": "user_specified" if metrics.get("mode") == "enabled" else "unrestricted"},
        {"field": "authors", "value": "、".join(authors) if authors else "不限", "state": "user_specified" if authors else "unrestricted"},
    ]
