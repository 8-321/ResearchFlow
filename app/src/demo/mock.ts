import type { Health, Plan, Preflight, Run, Template } from "../api/types";
import fixtureData from "./plan.fixture.json";
import templatesData from "./templates.fixture.json";

export const IS_DEMO = import.meta.env.VITE_DEMO === "1";
export const DEMO_SENTENCE = "我想找近五年关于纤维素摩擦发电机的综述，重点是原理和可穿戴传感器。";
export const DEMO_TOPIC = "纤维素基摩擦纳米发电机";

const FIXTURE = fixtureData as unknown as Plan;
const TEMPLATES = templatesData.templates as Template[];

const plans = new Map<string, Plan>();
const runs = new Map<string, Run[]>();

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function now(): string {
  return new Date().toISOString();
}

function nextId(prefix: string): string {
  return prefix + "_" + Math.random().toString(36).slice(2, 12);
}

function freshPlan(id: string): Plan {
  const plan = clone(FIXTURE);
  plan.plan_id = id;
  plan.status = "draft";
  plan.plan_revision = 1;
  plan.confirmed_at = null;
  plan.confirmed_revision = null;
  plan.created_at = now();
  plan.updated_at = now();
  plans.set(id, plan);
  runs.set(id, []);
  return clone(plan);
}

function invalidate(plan: Plan): void {
  if (plan.status === "confirmed" || plan.status === "running") {
    plan.status = "preview_ready";
    plan.plan_revision += 1;
    plan.confirmed_at = null;
    plan.confirmed_revision = null;
  }
  plan.updated_at = now();
}

function applyStructured(plan: Plan, structured: any): void {
  if (!structured) return;
  if (structured.topic) plan.topic = String(structured.topic);
  if (structured.object !== undefined) plan.object = String(structured.object);
  if (Array.isArray(structured.dimensions)) {
    plan.dimensions = structured.dimensions.map(String);
    plan.scope.dimensions = { mode: plan.dimensions.length ? "custom" : "unrestricted", selected: plan.dimensions, origin: "user_specified" };
  }
  if (Array.isArray(structured.literature_types)) {
    plan.scope.publication_types = {
      mode: structured.literature_types.length ? "custom" : "unrestricted",
      selected: structured.literature_types.map(String),
      match: "any"
    };
  }
  const year = new Date().getFullYear();
  const mode = String(structured.date_mode ?? "unrestricted");
  if (mode === "unrestricted") {
    plan.scope.date_range = { mode: "unrestricted", start: null, end: null, preset: null, display: "不限时间" };
  } else if (mode === "custom") {
    const start = structured.date_start ? Number(structured.date_start) : null;
    const end = structured.date_end ? Number(structured.date_end) : null;
    plan.scope.date_range = { mode: "custom", start, end, preset: null, display: `${start ?? "不限"}–${end ?? "不限"} 年` };
  } else {
    const count = mode === "last_3" ? 3 : mode === "last_10" ? 10 : 5;
    const begin = year - count + 1;
    plan.scope.date_range = { mode: "custom", start: begin, end: year, preset: mode, display: `近${count}年（${begin}–${year}，含当年）` };
  }
  if (Array.isArray(structured.languages)) {
    plan.scope.languages = { mode: structured.languages.length ? "custom" : "unrestricted", selected: structured.languages.map(String) };
  }
  if (Array.isArray(structured.providers)) {
    const chosen = new Set(structured.providers.map(String));
    plan.providers.forEach((provider) => { provider.enabled = chosen.has(provider.provider_name); });
  }
  if (structured.inclusion_text !== undefined) {
    plan.inclusion_criteria = String(structured.inclusion_text).split(/\n+/).map((line) => line.trim()).filter(Boolean);
  }
  if (structured.exclusion_text !== undefined) {
    plan.exclusion_criteria = String(structured.exclusion_text).split(/\n+/).map((line) => line.trim()).filter(Boolean);
  }
  plan.research_question = `围绕“${plan.topic}”，把相关综述找齐；帮你看清主要结论、证据够不够硬，以及还有哪些问题没解决。`;
  plan.updated_at = now();
}

function current(planId: string): Plan {
  const plan = plans.get(planId);
  if (plan) return plan;
  const revived = freshPlan(planId);
  return plans.get(revived.plan_id)!;
}

export const demoApi = {
  health: async (): Promise<Health> => ({
    status: "demo",
    app_version: "0.1.0-demo",
    phase: "demo",
    db: { ok: true },
    connectors: { enabled: false, mode: "disabled_in_demo" }
  }),
  preflight: async (): Promise<Preflight> => ({
    checked_at: now(),
    mode: "demo",
    blocking: false,
    items: [],
    plugin_count: 0,
    connectors_enabled: false,
    note: "演示版不读取本机文件、不调用任何外部服务。"
  }),
  templates: async () => ({ templates: TEMPLATES, note: "演示模板" }),
  createPlan: async (payload: any): Promise<Plan> => {
    const id = nextId("demo");
    const plan = freshPlan(id);
    plan.user_request_original = String(payload?.user_request_original ?? "");
    applyStructured(plan, payload?.structured);
    return clone(plan);
  },
  getPlan: async (planId: string): Promise<Plan> => clone(current(planId)),
  parsePlan: async (planId: string, structured?: any): Promise<Plan> => {
    const plan = current(planId);
    applyStructured(plan, structured);
    plan.status = "preview_ready";
    plan.updated_at = now();
    return clone(plan);
  },
  patchPlan: async (planId: string, payload: any): Promise<Plan> => {
    const plan = current(planId);
    if (typeof payload?.research_question === "string") plan.research_question = payload.research_question;
    invalidate(plan);
    return clone(plan);
  },
  updateTerm: async (planId: string, termId: string, payload: any): Promise<Plan> => {
    const plan = current(planId);
    const term = plan.terms.find((item) => item.term_id === termId);
    if (term && typeof payload?.enabled === "boolean") term.enabled = payload.enabled;
    invalidate(plan);
    return clone(plan);
  },
  addTerm: async (planId: string, payload: any): Promise<Plan> => {
    const plan = current(planId);
    plan.terms.push({
      term_id: nextId("term"),
      concept_group: String(payload?.concept_group ?? "自定义"),
      term: String(payload?.term ?? ""),
      language: String(payload?.language ?? "zh"),
      origin: "user_specified",
      evidence: "演示版手动添加",
      enabled: true
    });
    invalidate(plan);
    return clone(plan);
  },
  removeTerm: async (planId: string, termId: string): Promise<Plan> => {
    const plan = current(planId);
    plan.terms = plan.terms.filter((item) => item.term_id !== termId);
    invalidate(plan);
    return clone(plan);
  },
  updateFilter: async (planId: string, filterId: string, payload: any): Promise<Plan> => {
    const plan = current(planId);
    const filter = plan.filters.find((item) => item.filter_id === filterId);
    if (filter && typeof payload?.enabled === "boolean") filter.enabled = payload.enabled;
    invalidate(plan);
    return clone(plan);
  },
  updateProvider: async (planId: string, providerRowId: string, enabled: boolean): Promise<Plan> => {
    const plan = current(planId);
    const provider = plan.providers.find((item) => item.provider_row_id === providerRowId);
    if (provider) provider.enabled = enabled;
    invalidate(plan);
    return clone(plan);
  },
  confirmPlan: async (planId: string): Promise<Plan> => {
    const plan = current(planId);
    plan.status = "confirmed";
    plan.confirmed_at = now();
    plan.confirmed_revision = plan.plan_revision;
    plan.updated_at = now();
    return clone(plan);
  },
  cancelPlan: async (planId: string): Promise<Plan> => {
    const plan = current(planId);
    plan.status = "cancelled";
    plan.updated_at = now();
    return clone(plan);
  },
  getRuns: async (planId: string): Promise<{ runs: Run[] }> => ({ runs: clone(runs.get(planId) ?? []) }),
  createRun: async (planId: string): Promise<Run> => {
    const plan = current(planId);
    const run: Run = {
      run_id: nextId("run"),
      plan_id: planId,
      plan_revision: plan.plan_revision,
      confirmed_at: plan.confirmed_at ?? now(),
      status: "queued",
      execution_mode: "disabled_in_demo",
      connector_calls: 0,
      note: "演示版：没有发起任何外部请求。",
      created_at: now()
    };
    const list = runs.get(planId) ?? [];
    list.unshift(run);
    runs.set(planId, list);
    return clone(run);
  }
};
