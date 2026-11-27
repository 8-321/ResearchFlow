export interface FormState {
  topic: string;
  object: string;
  dimensions: string[];
  literatureTypes: string[];
  dateMode: "unrestricted" | "custom" | "last_3" | "last_5" | "last_10";
  dateStart: string;
  dateEnd: string;
  languages: string[];
  venue: string;
  metricsMode: "disabled" | "enabled";
  metricsScheme: string;
  metricsValue: string;
  metricsYear: string;
  authors: string;
  providers: string[];
  fulltextPreference: "unrestricted" | "oa_preferred" | "oa_only_legal";
  inclusionText: string;
  exclusionText: string;
  purpose: string;
  notes: string;
}

export const CURRENT_YEAR = new Date().getFullYear();

export const DEFAULT_PROVIDERS = ["OpenAlex", "Crossref"];

export function initialFormState(): FormState {
  return {
    topic: "",
    object: "",
    dimensions: [],
    literatureTypes: [],
    dateMode: "unrestricted",
    dateStart: "",
    dateEnd: "",
    languages: [],
    venue: "",
    metricsMode: "disabled",
    metricsScheme: "JCR",
    metricsValue: "",
    metricsYear: "",
    authors: "",
    providers: [...DEFAULT_PROVIDERS],
    fulltextPreference: "unrestricted",
    inclusionText: "",
    exclusionText: "",
    purpose: "general_survey",
    notes: ""
  };
}

export function toStructured(state: FormState) {
  return {
    topic: state.topic.trim(),
    object: state.object.trim(),
    dimensions: state.dimensions,
    literature_types: state.literatureTypes,
    date_mode: state.dateMode,
    date_start: state.dateStart ? Number(state.dateStart) : null,
    date_end: state.dateEnd ? Number(state.dateEnd) : null,
    languages: state.languages,
    venue: state.venue.trim(),
    metrics_mode: state.metricsMode,
    metrics_scheme: state.metricsScheme,
    metrics_value: state.metricsValue.trim(),
    metrics_year: state.metricsYear ? Number(state.metricsYear) : null,
    authors: state.authors.trim(),
    providers: state.providers,
    fulltext_preference: state.fulltextPreference,
    inclusion_text: state.inclusionText,
    exclusion_text: state.exclusionText,
    purpose: state.purpose,
    notes: state.notes
  };
}

export interface FormIssues {
  topic?: string;
  date?: string;
  metrics?: string;
}

export function validateForm(state: FormState, userText = ""): FormIssues {
  const issues: FormIssues = {};
  if (!state.topic.trim() && !userText.trim()) {
    issues.topic = "请填写研究领域 / 主题，系统不会生成空泛检索式。";
  }
  if (state.dateMode === "custom") {
    const start = state.dateStart ? Number(state.dateStart) : null;
    const end = state.dateEnd ? Number(state.dateEnd) : null;
    if (!start && !end) {
      issues.date = "自定义时间至少填写起始或结束年份。";
    } else if (start && end && start > end) {
      issues.date = "起始年份不能晚于结束年份。";
    } else if ((start && (start < 1800 || start > 2200)) || (end && (end < 1800 || end > 2200))) {
      issues.date = "年份需在 1800–2200 之间。";
    }
  }
  if (state.metricsMode === "enabled") {
    if (!state.metricsValue.trim() || !state.metricsYear) {
      issues.metrics = "启用期刊指标必须填写阈值与年份，否则不会生效。";
    }
  }
  return issues;
}

export function datePreview(state: FormState): string {
  if (state.dateMode === "unrestricted") return "不限时间";
  if (state.dateMode === "custom") {
    if (!state.dateStart && !state.dateEnd) return "自定义（未填年份）";
    return (state.dateStart || "不限") + "–" + (state.dateEnd || "不限") + " 年";
  }
  const count = Number(state.dateMode.replace("last_", ""));
  return "近" + count + "年（" + (CURRENT_YEAR - count + 1) + "–" + CURRENT_YEAR + "，含当年）";
}

export function detectNaturalHints(text: string): string[] {
  const hints: string[] = [];
  if (/近\s*[一二三四五六七八九十\d]+\s*年/.test(text)) hints.push("时间范围");
  if (/中英文|中文|英文|英语|汉语/.test(text)) hints.push("语言");
  if (/综述|研究论文|学位论文|专利|会议/.test(text)) hints.push("文献类型");
  if (/排[除斥]|不要|剔除/.test(text)) hints.push("排除条件");
  if (/JCR|影响因子|分区|Q1|一区|顶刊|高水平期刊/.test(text)) hints.push("期刊指标建议");
  return hints;
}

export function formStateFromPlan(plan: any): FormState {
  const base = initialFormState();
  const scope = plan?.scope ?? {};
  const snap = scope.structured_snapshot ?? {};
  const date = scope.date_range ?? {};
  const types = scope.publication_types?.selected ?? [];
  const languages = scope.languages?.selected ?? [];
  const metrics = scope.metrics ?? {};
  const authors = scope.authors?.selected ?? [];
  const dimensions = snap.dimensions ?? plan?.dimensions ?? [];
  const venue = (scope.venue?.selected ?? [])[0] ?? "";
  const providers = snap.providers ?? (plan?.providers ?? []).filter((item: any) => item.enabled).map((item: any) => item.provider_name);
  return {
    ...base,
    topic: snap.topic ?? plan?.topic ?? "",
    object: snap.object ?? plan?.object ?? "",
    dimensions,
    literatureTypes: snap.literature_types ?? types,
    dateMode: snap.date_mode ?? (date.mode === "custom" ? "custom" : "unrestricted"),
    dateStart: String(snap.date_start ?? date.start ?? ""),
    dateEnd: String(snap.date_end ?? date.end ?? ""),
    languages: snap.languages ?? languages,
    venue: snap.venue ?? venue,
    metricsMode: snap.metrics_mode ?? metrics.mode ?? "disabled",
    metricsScheme: snap.metrics_scheme ?? metrics.scheme ?? "JCR",
    metricsValue: snap.metrics_value ?? metrics.value ?? "",
    metricsYear: String(snap.metrics_year ?? metrics.year ?? ""),
    authors: snap.authors ?? authors.join(", "),
    providers: providers.length ? providers : [...DEFAULT_PROVIDERS],
    fulltextPreference: snap.fulltext_preference ?? scope.fulltext_preference ?? "unrestricted",
    inclusionText: snap.inclusion_text ?? (plan?.inclusion_criteria ?? []).join("\n"),
    exclusionText: snap.exclusion_text ?? (plan?.exclusion_criteria ?? []).join("\n"),
    purpose: snap.purpose ?? scope.purpose ?? "general_survey",
    notes: snap.notes ?? plan?.notes ?? ""
  };
}
