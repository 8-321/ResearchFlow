import type { Plan } from "../api/types";

export function makePlan(overrides: Partial<Plan> = {}): Plan {
  const base: Plan = {
    schema_version: "1.0",
    plan_id: "pln_test0001",
    status: "preview_ready",
    plan_revision: 1,
    confirmed_at: null,
    confirmed_revision: null,
    requires_user_confirmation: true,
    user_request_original: "帮我找纤维素基摩擦纳米发电机的高质量综述",
    research_question: "围绕“纤维素基摩擦纳米发电机”，系统梳理综述，识别主要结论与研究缺口。",
    topic: "纤维素基摩擦纳米发电机",
    object: "",
    dimensions: [],
    scope: {
      date_range: { mode: "unrestricted", start: null, end: null, display: "不限时间" },
      publication_types: { mode: "custom", selected: ["review"], match: "any" },
      languages: { mode: "unrestricted", selected: [] },
      venue: { mode: "unrestricted", selected: [] },
      metrics: { mode: "disabled", suggestion: false },
      authors: { mode: "unrestricted", selected: [] },
      dimensions: { mode: "unrestricted", selected: [], origin: "unrestricted" }
    },
    terms: [
      { term_id: "trm_1", concept_group: "纤维素", term: "纤维素", language: "zh", origin: "user_implied", evidence: "用户输入", enabled: true },
      { term_id: "trm_2", concept_group: "纤维素", term: "cellulose", language: "en", origin: "user_translation", evidence: "标准译名", enabled: true },
      { term_id: "trm_3", concept_group: "摩擦纳米发电机", term: "TENG", language: "en", origin: "system_suggestion", evidence: "扩展", enabled: false }
    ],
    filters: [
      {
        filter_id: "flt_1",
        field: "publication_types",
        operator: "in",
        value: ["review"],
        origin: "user_specified",
        restrictive: true,
        enabled: true,
        confirmed_by_user: true,
        label: "文献类型：综述",
        rationale: "用户明确提出的文献类型。"
      }
    ],
    assumptions: [
      {
        assumption_id: "asm_1",
        field: "languages",
        default_label: "语言",
        default_value: "不限",
        rationale: "未指定语言时不得默认只检索英文。",
        restrictive: false,
        user_choice: null
      }
    ],
    providers: [
      {
        provider_row_id: "prv_1",
        provider_name: "OpenAlex",
        enabled: true,
        capability_note: "跨学科元数据与主题检索。",
        limitation_note: "无 key 约 10 请求/秒。",
        execution_mode: "disabled_in_phase1"
      }
    ],
    inclusion_criteria: [],
    exclusion_criteria: [],
    sort_rules: [],
    query_previews: [
      {
        provider: "OpenAlex",
        applicable: true,
        query: '("纤维素" OR "cellulose")&filter=type:review',
        field_syntax_note: "title_and_abstract.search 支持布尔与引号短语。",
        limitations: ["未索引全文。"],
        not_executed: true
      }
    ],
    coverage_gaps: ["Phase 1 未执行任何检索。"],
    warnings: [],
    notes: "",
    parse_engine: "deterministic_rules",
    parse_rule_version: "rules-2026.11.27",
    authorization: {
      grants: ["执行当前 revision 的文献元数据检索"],
      does_not_grant: ["下载全文 PDF", "写入 Zotero（条目、集合、批注）"],
      scope_note: "确认检索计划不等于授权任何下载、上传、写入 Zotero 或文件覆盖操作。",
      phase1_note: "Phase 1 未接入任何连接器；即使确认，也不会发起外部请求。"
    },
    created_at: "2026-11-27T11:00:00+08:00",
    updated_at: "2026-11-27T11:00:00+08:00"
  };
  return { ...base, ...overrides };
}
