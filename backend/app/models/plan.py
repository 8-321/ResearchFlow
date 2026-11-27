"""Pydantic models for the Phase 1 search-plan contract."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

LiteratureType = Literal[
    "review",
    "systematic_review",
    "meta_analysis",
    "research_article",
    "methods_paper",
    "conference_paper",
    "patent",
    "thesis",
    "other",
]

DateMode = Literal["unrestricted", "custom", "last_3", "last_5", "last_10"]
FulltextPreference = Literal["unrestricted", "oa_preferred", "oa_only_legal"]
MetricsMode = Literal["disabled", "enabled"]
PlanStatus = Literal[
    "draft", "preview_ready", "confirmed", "running", "completed", "failed", "cancelled"
]

PROVIDER_NAMES = ("OpenAlex", "Crossref", "Semantic Scholar", "CORE", "Unpaywall")
DIMENSION_OPTIONS = ("材料", "制备方法", "结构", "机理", "性能", "应用", "表征", "可靠性", "工艺", "算法")


class StructuredInput(BaseModel):
    topic: str = ""
    object: str = ""
    dimensions: list[str] = Field(default_factory=list)
    literature_types: list[LiteratureType] = Field(default_factory=list)
    date_mode: DateMode = "unrestricted"
    date_start: int | None = None
    date_end: int | None = None
    languages: list[str] = Field(default_factory=list)
    venue: str = ""
    metrics_mode: MetricsMode = "disabled"
    metrics_scheme: str = ""
    metrics_value: str = ""
    metrics_year: int | None = None
    authors: str = ""
    providers: list[str] = Field(default_factory=list)
    fulltext_preference: FulltextPreference = "unrestricted"
    inclusion_text: str = ""
    exclusion_text: str = ""
    purpose: str = "general_survey"
    notes: str = ""

    @field_validator("languages")
    @classmethod
    def _valid_languages(cls, value: list[str]) -> list[str]:
        allowed = {"zh", "en", "other"}
        bad = [item for item in value if item not in allowed]
        if bad:
            raise ValueError(f"unsupported language code: {bad}")
        return value

    @field_validator("providers")
    @classmethod
    def _valid_providers(cls, value: list[str]) -> list[str]:
        bad = [item for item in value if item not in PROVIDER_NAMES]
        if bad:
            raise ValueError(f"unsupported provider: {bad}")
        return value

    @field_validator("date_start", "date_end")
    @classmethod
    def _year_range(cls, value: int | None) -> int | None:
        if value is None:
            return value
        if value < 1800 or value > 2200:
            raise ValueError("year out of supported range")
        return value


class PlanCreate(BaseModel):
    user_request_original: str = Field(min_length=2, max_length=4000)
    structured: StructuredInput = Field(default_factory=StructuredInput)
    template_id: str | None = None


class PlanPatch(BaseModel):
    research_question: str | None = Field(default=None, max_length=2000)
    topic: str | None = Field(default=None, max_length=300)
    object: str | None = Field(default=None, max_length=300)
    scope: dict | None = None
    inclusion_criteria: list[str] | None = None
    exclusion_criteria: list[str] | None = None
    notes: str | None = Field(default=None, max_length=4000)


class TermCreate(BaseModel):
    concept_group: str = Field(min_length=1, max_length=200)
    term: str = Field(min_length=1, max_length=300)
    language: Literal["zh", "en", "other"] = "zh"
    origin: Literal["user_specified", "user_implied", "user_translation", "system_suggestion"] = "user_specified"


class TermPatch(BaseModel):
    term: str | None = Field(default=None, min_length=1, max_length=300)
    enabled: bool | None = None


class FilterPatch(BaseModel):
    enabled: bool | None = None
    value: object | None = None
    confirmed_by_user: bool | None = None


class ProviderPatch(BaseModel):
    enabled: bool


class ConfirmRequest(BaseModel):
    confirmed_by_user: bool = False
    acknowledged_scope: bool = False


class SearchRunCreate(BaseModel):
    plan_id: str = Field(min_length=3, max_length=80)


class TermOut(BaseModel):
    term_id: str
    concept_group: str
    term: str
    language: str
    origin: str
    evidence: str
    enabled: bool


class FilterOut(BaseModel):
    filter_id: str
    field: str
    operator: str
    value: object
    origin: str
    restrictive: bool
    enabled: bool
    confirmed_by_user: bool
    label: str
    rationale: str


class AssumptionOut(BaseModel):
    assumption_id: str
    field: str
    default_label: str
    default_value: str
    rationale: str
    restrictive: bool
    user_choice: str | None


class ProviderOut(BaseModel):
    provider_row_id: str
    provider_name: str
    enabled: bool
    capability_note: str
    limitation_note: str
    execution_mode: str


class QueryPreview(BaseModel):
    provider: str
    applicable: bool
    query: str
    field_syntax_note: str
    limitations: list[str]
    not_executed: bool = True


class PlanOut(BaseModel):
    schema_version: str = "1.0"
    plan_id: str
    status: PlanStatus
    plan_revision: int
    confirmed_at: str | None
    confirmed_revision: int | None
    requires_user_confirmation: bool
    user_request_original: str
    research_question: str
    topic: str
    object: str
    dimensions: list[str]
    scope: dict
    terms: list[TermOut]
    filters: list[FilterOut]
    assumptions: list[AssumptionOut]
    providers: list[ProviderOut]
    inclusion_criteria: list[str]
    exclusion_criteria: list[str]
    sort_rules: list[dict]
    query_previews: list[QueryPreview]
    coverage_gaps: list[str]
    warnings: list[str]
    notes: str
    parse_engine: str | None
    parse_rule_version: str | None
    authorization: dict
    created_at: str
    updated_at: str


class PlanListItem(BaseModel):
    plan_id: str
    status: str
    plan_revision: int
    topic: str
    research_question: str
    user_request_original: str
    confirmed_at: str | None
    created_at: str
    updated_at: str


class RunOut(BaseModel):
    run_id: str
    plan_id: str
    plan_revision: int
    confirmed_at: str
    status: str
    execution_mode: str
    connector_calls: int
    note: str
    created_at: str
