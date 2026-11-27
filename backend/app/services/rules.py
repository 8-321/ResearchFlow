"""Deterministic rule engine used in Phase 1.

It never calls a network service and never pretends to be an LLM. Every default is
explicitly labelled so the preview can distinguish user-specified conditions from
system assumptions.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime

from zoneinfo import ZoneInfo

CURRENT_YEAR = datetime.now(ZoneInfo("Asia/Shanghai")).year

NUMERALS = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10}

LITERATURE_LABELS = {
    "review": "综述",
    "systematic_review": "系统综述",
    "meta_analysis": "Meta-analysis",
    "research_article": "原创研究论文",
    "methods_paper": "方法论文",
    "conference_paper": "会议论文",
    "patent": "专利",
    "thesis": "学位论文",
    "other": "其他",
}

LANGUAGE_LABELS = {"zh": "中文", "en": "英文", "other": "其他语言"}

PURPOSE_LABELS = {
    "general_survey": "常规领域调研",
    "quick_scan": "快速调研",
    "review_prep": "综述准备",
    "systematic_review": "系统综述",
    "topic_selection": "选题",
    "method_comparison": "方法比较",
    "author_tracking": "作者/团队追踪",
    "deep_reading": "论文精读",
}

CONCEPTS: dict[str, dict] = {
    "摩擦纳米发电机": {"en": ["triboelectric nanogenerator", "TENG"], "related": ["triboelectric generator", "nanogenerator"]},
    "纤维素": {"en": ["cellulose"], "related": ["cellulose nanofibril", "nanocellulose"]},
    "纳米纤维素": {"en": ["nanocellulose"], "related": ["cellulose nanofibril", "CNF"]},
    "水凝胶": {"en": ["hydrogel"], "related": ["hydrogels", "ionic hydrogel"]},
    "钙钛矿": {"en": ["perovskite"], "related": ["perovskite solar cell"]},
    "锂离子电池": {"en": ["lithium-ion battery"], "related": ["lithium ion battery", "LIB"]},
    "钠离子电池": {"en": ["sodium-ion battery"], "related": ["sodium ion battery"]},
    "机器学习": {"en": ["machine learning"], "related": ["deep learning", "neural network"]},
    "深度学习": {"en": ["deep learning"], "related": ["neural network"]},
    "石墨烯": {"en": ["graphene"], "related": ["graphene oxide", "rGO"]},
    "碳纳米管": {"en": ["carbon nanotube"], "related": ["CNT", "carbon nanotubes"]},
    "可穿戴": {"en": ["wearable"], "related": ["wearable electronics", "wearable sensor"]},
    "传感器": {"en": ["sensor"], "related": ["sensing", "sensor array"]},
    "自供电": {"en": ["self-powered"], "related": ["self-powering", "energy harvesting"]},
    "能量收集": {"en": ["energy harvesting"], "related": ["energy harvester"]},
    "压电": {"en": ["piezoelectric"], "related": ["piezoelectricity", "piezoelectric nanogenerator"]},
    "热电": {"en": ["thermoelectric"], "related": ["thermoelectric generator"]},
    "超级电容器": {"en": ["supercapacitor"], "related": ["supercapacitors", "electrochemical capacitor"]},
    "光催化": {"en": ["photocatalysis"], "related": ["photocatalyst", "photocatalytic"]},
    "金属有机框架": {"en": ["metal-organic framework"], "related": ["MOF", "MOFs"]},
    "共价有机框架": {"en": ["covalent organic framework"], "related": ["COF", "COFs"]},
    "抗菌": {"en": ["antibacterial"], "related": ["antimicrobial", "antibacterial activity"]},
    "药物递送": {"en": ["drug delivery"], "related": ["drug delivery system", "nanomedicine"]},
    "海水淡化": {"en": ["desalination"], "related": ["solar desalination", "membrane distillation"]},
    "膜": {"en": ["membrane"], "related": ["membranes", "membrane separation"]},
    "柔性": {"en": ["flexible"], "related": ["stretchable", "flexible electronics"]},
    "电磁屏蔽": {"en": ["electromagnetic interference shielding"], "related": ["EMI shielding"]},
    "热管理": {"en": ["thermal management"], "related": ["thermal conductivity"]},
    "催化剂": {"en": ["catalyst"], "related": ["catalysis", "electrocatalyst"]},
    "电解水": {"en": ["water electrolysis"], "related": ["hydrogen evolution reaction", "oxygen evolution reaction"]},
    "二氧化碳还原": {"en": ["CO2 reduction"], "related": ["CO2RR", "carbon dioxide reduction"]},
    "增材制造": {"en": ["additive manufacturing"], "related": ["3D printing"]},
    "3D打印": {"en": ["3D printing"], "related": ["additive manufacturing"]},
    "界面工程": {"en": ["interface engineering"], "related": ["surface modification"]},
    "缺陷工程": {"en": ["defect engineering"], "related": ["defect"]},
    "单原子": {"en": ["single atom"], "related": ["single-atom catalyst", "SAC"]},
    "固态电解质": {"en": ["solid electrolyte"], "related": ["solid-state electrolyte"]},
    "锌离子电池": {"en": ["zinc-ion battery"], "related": ["aqueous zinc battery"]},
    "生物传感器": {"en": ["biosensor"], "related": ["biosensing"]},
    "微流控": {"en": ["microfluidics"], "related": ["microfluidic"]},
    "有限元": {"en": ["finite element"], "related": ["finite element analysis", "FEA"]},
    "分子动力学": {"en": ["molecular dynamics"], "related": ["MD simulation"]},
    "密度泛函": {"en": ["density functional theory"], "related": ["DFT"]},
}

FILLER = re.compile(r"(基于|用于|面向|围绕|关于|针对|及其|以及|相关|研究|文献|论文|综述|材料|器件|结构|性能|应用|的|与|和|及|基)")

DIMENSION_KEYWORDS = {
    "材料": ("材料",),
    "制备方法": ("制备", "合成", "工艺"),
    "结构": ("结构", "形貌", "微观结构"),
    "机理": ("机理", "机制", "原理"),
    "性能": ("性能", "效率", "输出"),
    "应用": ("应用", "场景"),
    "表征": ("表征", "测试", "谱"),
    "可靠性": ("可靠性", "稳定性", "耐久"),
    "工艺": ("工艺", "加工", "制造"),
    "算法": ("算法", "模型", "计算"),
}

METRIC_PATTERN = re.compile(r"(JCR|影响因子|分区|Q1|Q2|一区|二区|三区|顶刊|高水平期刊|SCI)", re.IGNORECASE)


@dataclass
class DateSpec:
    mode: str = "unrestricted"
    start: int | None = None
    end: int | None = None
    preset: str | None = None
    display: str = "不限时间"

    def as_dict(self) -> dict:
        return {"mode": self.mode, "start": self.start, "end": self.end, "preset": self.preset, "display": self.display}


@dataclass
class ParseResult:
    topic: str = ""
    object: str = ""
    dimensions: list[str] = field(default_factory=list)
    literature_types: list[str] = field(default_factory=list)
    date: DateSpec = field(default_factory=DateSpec)
    languages: list[str] = field(default_factory=list)
    venue: str = ""
    authors: str = ""
    metrics_suggestion: bool = False
    fulltext_preference: str = "unrestricted"
    purpose: str = "general_survey"
    inclusions: list[str] = field(default_factory=list)
    exclusions: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    terms: list[dict] = field(default_factory=list)


def _cn_number(token: str) -> int | None:
    if token.isdigit():
        return int(token)
    if token in NUMERALS:
        return NUMERALS[token]
    if token == "十":
        return 10
    return None


def _strip_exclusion_clauses(text: str) -> tuple[str, list[str]]:
    items: list[str] = []
    pattern = re.compile(r"(?:排除|剔除|不要|不看|不包括|不包含)\s*([^。；;\n]+)")
    for match in pattern.finditer(text):
        raw = match.group(1)
        for piece in re.split(r"[、,，和及或/]", raw):
            piece = piece.strip(" 的。；;")
            if piece:
                items.append(piece)
    cleaned = pattern.sub(" ", text)
    return cleaned, items


def extract_date(text: str, current_year: int = CURRENT_YEAR) -> DateSpec:
    match = re.search(r"(20\d{2})\s*(?:-|–|—|~|～|至|到)\s*(20\d{2})", text)
    if match:
        start, end = sorted((int(match.group(1)), int(match.group(2))))
        return DateSpec("custom", start, end, None, f"{start}–{end} 年")
    match = re.search(r"近\s*([一二三四五六七八九十\d]+)\s*年", text)
    if match:
        count = _cn_number(match.group(1))
        if count and count > 0:
            start = current_year - count + 1
            end = current_year
            return DateSpec("custom", start, end, f"last_{count}", f"近{count}年（{start}–{end}，含当年）")
    match = re.search(r"(20\d{2})\s*年?\s*(?:以来|以后|之后|起)", text)
    if match:
        start = int(match.group(1))
        return DateSpec("custom", start, None, None, f"{start} 年至今")
    match = re.search(r"(?:发表于|在)\s*(20\d{2})\s*年", text)
    if match:
        year = int(match.group(1))
        return DateSpec("custom", year, year, None, f"{year} 年")
    return DateSpec()


def extract_languages(text: str) -> list[str]:
    found: list[str] = []
    if re.search(r"中英文|中英|中文和英文|中、英文", text):
        return ["zh", "en"]
    if re.search(r"中文|汉语|华语", text):
        found.append("zh")
    if re.search(r"英文|英语|外文", text):
        found.append("en")
    if re.search(r"其他语言|小语种", text):
        found.append("other")
    return found


def extract_literature_types(text: str) -> list[str]:
    found: list[str] = []
    if "系统综述" in text:
        found.append("systematic_review")
    if re.search(r"meta\s*分析|meta-analysis", text, re.IGNORECASE):
        found.append("meta_analysis")
    remaining = text.replace("系统综述", "").replace("Meta-analysis", "").replace("meta分析", "")
    if "综述" in remaining:
        found.append("review")
    if re.search(r"原创研究论文|原创论文|研究论文|研究性论文|原始研究|实验论文", text):
        found.append("research_article")
    if re.search(r"方法论文|方法学论文", text):
        found.append("methods_paper")
    if re.search(r"会议论文|会议文章|conference", text, re.IGNORECASE):
        found.append("conference_paper")
    if re.search(r"学位论文|毕业论文|thesis", text, re.IGNORECASE):
        found.append("thesis")
    if "专利" in text:
        found.append("patent")
    deduped: list[str] = []
    for item in found:
        if item not in deduped:
            deduped.append(item)
    return deduped


def extract_dimensions(text: str) -> list[str]:
    found: list[str] = []
    for dimension, keywords in DIMENSION_KEYWORDS.items():
        if any(keyword in text for keyword in keywords):
            found.append(dimension)
    return found


def extract_purpose(text: str) -> str:
    mapping = [
        ("systematic_review", r"系统综述"),
        ("review_prep", r"综述准备|写综述|综述写作"),
        ("topic_selection", r"选题|找方向|研究空白"),
        ("method_comparison", r"方法比较|方法对比"),
        ("author_tracking", r"作者|团队|课题组|追踪"),
        ("deep_reading", r"精读|逐篇"),
        ("quick_scan", r"快速调研|快速了解|摸底"),
    ]
    for purpose, pattern in mapping:
        if re.search(pattern, text):
            return purpose
    return "general_survey"


def extract_topic(text: str) -> str:
    patterns = [
        r"围绕\s*(.{2,80}?)\s*(?:，|,|。|；|;|寻找|检索|查找|找|做|写|准备|$)",
        r"关于\s*(.{2,80}?)\s*(?:的文献|的论文|的综述|，|,|。|$)",
        r"【(.{2,80}?)】",
        r"《(.{2,80}?)》",
        r"研究\s*(.{2,60}?)\s*(?:的文献|的论文|的综述|，|,|。|$)",
    ]
    for pattern in patterns:
        match = re.search(pattern, text)
        if match:
            candidate = match.group(1).strip(" 的，,。；;")
            if len(candidate) >= 2:
                return candidate
    fallback = text.strip()
    fallback = re.sub(r"^(帮我|请|我想|我要|需要|麻烦|寻找|查找|检索|找)+", "", fallback)
    fallback = re.sub(r"(的文献|的论文|的综述|文献|论文|综述|研究论文)$", "", fallback)
    fallback = re.sub(r"(近\s*[一二三四五六七八九十\d]+\s*年|中英文|中文|英文)", "", fallback)
    fallback = fallback.strip(" 的，,。；;：:")
    return fallback if 2 <= len(fallback) <= 80 else ""


def extract_object(text: str) -> str:
    match = re.search(r"(?:研究对象|对象)[：:\s]+([^，,。；;\n]{2,40})", text)
    if match:
        return match.group(1).strip()
    match = re.search(r"针对\s*(.{2,40}?)\s*(?:的|，|,|。|$)", text)
    if match:
        return match.group(1).strip()
    return ""


def build_terms(topic: str, object_text: str) -> tuple[list[dict], list[str]]:
    warnings: list[str] = []
    terms: list[dict] = []
    haystack = f"{topic} {object_text}".strip()
    matched: list[tuple[int, int, str]] = []
    for concept in sorted(CONCEPTS, key=len, reverse=True):
        if len(concept) < 2:
            continue
        start = 0
        while True:
            index = haystack.find(concept, start)
            if index < 0:
                break
            end = index + len(concept)
            if all(end <= s or index >= e for s, e, _ in matched):
                matched.append((index, end, concept))
            start = end
    matched.sort(key=lambda item: item[0])

    seen_concepts: set[str] = set()
    for _, _, concept in matched:
        if concept in seen_concepts:
            continue
        seen_concepts.add(concept)
        entry = CONCEPTS[concept]
        group = concept
        terms.append({"concept_group": group, "term": concept, "language": "zh", "origin": "user_implied", "evidence": f"用户输入中出现「{concept}」", "enabled": True})
        for english in entry["en"]:
            terms.append({"concept_group": group, "term": english, "language": "en", "origin": "user_translation", "evidence": f"「{concept}」的标准英文表达", "enabled": True})
        for related in entry["related"]:
            terms.append({"concept_group": group, "term": related, "language": "en", "origin": "system_suggestion", "evidence": "扩展同义词，默认关闭，需用户确认", "enabled": False})

    if not matched:
        for piece in re.split(r"[、,，/；;。\s]+", haystack):
            piece = FILLER.sub("", piece).strip()
            if 2 <= len(piece) <= 40:
                terms.append({"concept_group": piece, "term": piece, "language": "zh", "origin": "user_implied", "evidence": "用户输入中的主题片段", "enabled": True})
                warnings.append(f"「{piece}」缺少经核验的英文表达，请在预览中补充，否则检索式将直接使用中文。")

    if not terms:
        cleaned = extract_topic(haystack) or haystack.strip()
        if cleaned:
            terms.append({"concept_group": cleaned, "term": cleaned, "language": "zh", "origin": "user_implied", "evidence": "用户输入主题", "enabled": True})
            warnings.append("未能匹配内置术语库，检索式将直接使用中文主题；请补充英文术语。")
    return terms, warnings


def parse_request(user_text: str, structured: dict) -> ParseResult:
    cleaned_text, exclusions = _strip_exclusion_clauses(user_text)
    result = ParseResult()
    result.exclusions = exclusions

    topic = (structured.get("topic") or "").strip() or extract_topic(cleaned_text)
    if not topic:
        raise ValueError("topic_required")
    result.topic = topic
    result.object = (structured.get("object") or "").strip() or extract_object(cleaned_text)

    structured_types = structured.get("literature_types") or []
    result.literature_types = list(dict.fromkeys(structured_types + extract_literature_types(cleaned_text)))

    date_mode = structured.get("date_mode") or "unrestricted"
    if date_mode == "unrestricted":
        result.date = extract_date(cleaned_text)
    elif date_mode == "custom":
        start = structured.get("date_start")
        end = structured.get("date_end")
        if start or end:
            if start and end and start > end:
                start, end = end, start
            result.date = DateSpec("custom", start, end, None, f"{start or '不限'}–{end or '不限'} 年")
        else:
            result.warnings.append("选择了自定义时间但未填写年份，已按“不限时间”处理。")
    else:
        count = {"last_3": 3, "last_5": 5, "last_10": 10}[date_mode]
        start = CURRENT_YEAR - count + 1
        result.date = DateSpec("custom", start, CURRENT_YEAR, date_mode, f"近{count}年（{start}–{CURRENT_YEAR}，含当年）")

    result.languages = list(dict.fromkeys((structured.get("languages") or []) + extract_languages(cleaned_text)))
    result.venue = (structured.get("venue") or "").strip()
    result.authors = (structured.get("authors") or "").strip()
    result.dimensions = list(dict.fromkeys((structured.get("dimensions") or []) + extract_dimensions(cleaned_text)))
    result.fulltext_preference = structured.get("fulltext_preference") or "unrestricted"
    result.purpose = structured.get("purpose") or extract_purpose(cleaned_text)
    result.metrics_suggestion = bool(METRIC_PATTERN.search(cleaned_text)) and structured.get("metrics_mode") != "enabled"

    inclusion_text = (structured.get("inclusion_text") or "").strip()
    if inclusion_text:
        result.inclusions = [item.strip() for item in re.split(r"[\n；;]+", inclusion_text) if item.strip()]
    exclusion_text = (structured.get("exclusion_text") or "").strip()
    if exclusion_text:
        result.exclusions.extend(item.strip() for item in re.split(r"[\n；;]+", exclusion_text) if item.strip())
    result.exclusions = list(dict.fromkeys(result.exclusions))

    result.terms, term_warnings = build_terms(topic, result.object)
    result.warnings.extend(term_warnings)
    if result.metrics_suggestion:
        result.warnings.append("检测到期刊指标相关表述，已生成“建议，待确认”的排序建议；未启用，不构成排除。")
    if result.exclusions:
        result.warnings.append("排除条件仅记录为计划条件；Phase 1 不编译为来源语法，需在 Phase 2 逐来源核验 NOT 支持。")
    return result
