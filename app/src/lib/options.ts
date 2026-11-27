export const LITERATURE_OPTIONS = [
  { value: "review", label: "综述", hint: "叙述性综述" },
  { value: "systematic_review", label: "系统综述", hint: "PRISMA / 系统检索" },
  { value: "meta_analysis", label: "Meta-analysis", hint: "定量合并" },
  { value: "research_article", label: "原创研究论文", hint: "实验/实证" },
  { value: "methods_paper", label: "方法论文", hint: "方法学贡献" },
  { value: "conference_paper", label: "会议论文", hint: "会议录" },
  { value: "thesis", label: "学位论文", hint: "硕博论文" },
  { value: "patent", label: "专利", hint: "专利文献" }
] as const;

export const LANGUAGE_OPTIONS = [
  { value: "zh", label: "中文" },
  { value: "en", label: "英文" },
  { value: "other", label: "其他语言" }
] as const;

export const DIMENSION_OPTIONS = ["材料", "制备方法", "结构", "机理", "性能", "应用", "表征", "可靠性", "工艺", "算法"];

export const PURPOSE_OPTIONS = [
  { value: "general_survey", label: "常规领域调研" },
  { value: "quick_scan", label: "快速调研" },
  { value: "review_prep", label: "综述准备" },
  { value: "systematic_review", label: "系统综述" },
  { value: "topic_selection", label: "选题" },
  { value: "method_comparison", label: "方法比较" },
  { value: "author_tracking", label: "作者 / 团队追踪" },
  { value: "deep_reading", label: "论文精读" }
] as const;

export const PROVIDER_INFO = [
  {
    name: "OpenAlex",
    capability: "跨学科元数据与摘要检索，覆盖广。",
    limitation: "无 key 约 10 请求/秒；专利覆盖有限。"
  },
  {
    name: "Crossref",
    capability: "DOI 权威元数据，适合题名/作者/期刊核验。",
    limitation: "主题召回较弱；无独立综述类型；不支持语言过滤。"
  },
  {
    name: "Semantic Scholar",
    capability: "语义相关性较强，提供引用与 OA 链接。",
    limitation: "需 API key；中文覆盖有限。"
  },
  {
    name: "CORE",
    capability: "聚合开放获取全文与元数据。",
    limitation: "需 API key；过滤语法待核验。"
  },
  {
    name: "Unpaywall",
    capability: "按 DOI 查询合法开放获取位置。",
    limitation: "不支持主题检索，仅用于全文定位。"
  }
] as const;

export const METRIC_SCHEMES = [
  { value: "JCR", label: "JCR 分区 / 影响因子" },
  { value: "CAS", label: "中科院分区" },
  { value: "CUSTOM", label: "其他指定指标" }
];

export const STATUS_LABELS: Record<string, string> = {
  draft: "草稿",
  preview_ready: "待确认",
  confirmed: "已确认",
  running: "执行中",
  completed: "已完成",
  failed: "失败",
  cancelled: "已取消"
};

export const ORIGIN_LABELS: Record<string, string> = {
  user_specified: "用户指定",
  user_implied: "用户原文",
  user_translation: "标准译名",
  system_suggestion: "建议，待确认",
  default: "默认"
};
