export type PlanStatus =
  | "draft"
  | "preview_ready"
  | "confirmed"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export interface Term {
  term_id: string;
  concept_group: string;
  term: string;
  language: "zh" | "en" | "other" | string;
  origin: string;
  evidence: string;
  enabled: boolean;
}

export interface Filter {
  filter_id: string;
  field: string;
  operator: string;
  value: unknown;
  origin: string;
  restrictive: boolean;
  enabled: boolean;
  confirmed_by_user: boolean;
  label: string;
  rationale: string;
}

export interface Assumption {
  assumption_id: string;
  field: string;
  default_label: string;
  default_value: string;
  rationale: string;
  restrictive: boolean;
  user_choice: string | null;
}

export interface Provider {
  provider_row_id: string;
  provider_name: string;
  enabled: boolean;
  capability_note: string;
  limitation_note: string;
  execution_mode: string;
}

export interface QueryPreview {
  provider: string;
  applicable: boolean;
  query: string;
  field_syntax_note: string;
  limitations: string[];
  not_executed: boolean;
}

export interface Authorization {
  grants: string[];
  does_not_grant: string[];
  scope_note: string;
  phase1_note: string;
}

export interface Plan {
  schema_version: string;
  plan_id: string;
  status: PlanStatus;
  plan_revision: number;
  confirmed_at: string | null;
  confirmed_revision: number | null;
  requires_user_confirmation: boolean;
  user_request_original: string;
  research_question: string;
  topic: string;
  object: string;
  dimensions: string[];
  scope: Record<string, any>;
  terms: Term[];
  filters: Filter[];
  assumptions: Assumption[];
  providers: Provider[];
  inclusion_criteria: string[];
  exclusion_criteria: string[];
  sort_rules: Array<Record<string, unknown>>;
  query_previews: QueryPreview[];
  coverage_gaps: string[];
  warnings: string[];
  notes: string;
  parse_engine: string | null;
  parse_rule_version: string | null;
  authorization: Authorization;
  created_at: string;
  updated_at: string;
}

export interface Run {
  run_id: string;
  plan_id: string;
  plan_revision: number;
  confirmed_at: string;
  status: string;
  execution_mode: string;
  connector_calls: number;
  note: string;
  created_at: string;
}

export interface Template {
  id: string;
  title: string;
  description: string;
  text: string;
}

export interface PreflightItem {
  id: string;
  title: string;
  status: string;
  severity: "ok" | "p0" | "p1" | "p2" | string;
  detail: string;
  action: string;
  evidence: string;
}

export interface Preflight {
  checked_at: string;
  mode: string;
  blocking: boolean;
  items: PreflightItem[];
  plugin_count: number;
  connectors_enabled: boolean;
  note: string;
}

export interface Health {
  status: string;
  app_version: string;
  phase: string;
  db: { ok: boolean };
  connectors: { enabled: boolean; mode: string };
}
