from __future__ import annotations

from fastapi import APIRouter

router = APIRouter()

TEMPLATES = [
    {
        "id": "high_quality_review",
        "title": "高质量综述",
        "description": "只找综述，不额外附加近五年、英文或分区门槛。",
        "text": "请围绕【研究领域/主题】寻找高质量综述。\n重点关注：【材料/结构/机理/性能/应用，可多选】。\n时间范围：【不限/起止年份/近几年】。\n期刊要求：【不限/指定期刊/指定指标】。\n语言：【不限/中文/英文】。\n请先生成检索计划预览，不要直接检索。",
    },
    {
        "id": "review_plus_research",
        "title": "综述 + 研究论文",
        "description": "同时覆盖综述与原创研究，用同一份计划对齐条件。",
        "text": "围绕【主题】同时检索综述和原创研究论文。\n希望比较：【方法/性能/机制/应用场景】。\n时间范围：【不限/近5年/起止年份】。\n语言：【不限/中文/英文】。\n先给出检索计划预览，不要直接检索或下载。",
    },
    {
        "id": "material_mechanism",
        "title": "材料 / 机制",
        "description": "按材料、结构、机理、性能四组概念拆术语。",
        "text": "研究对象：【材料/器件/结构】。\n研究主题：【机理/性能/制备/表征】。\n希望回答：【核心问题】。\n时间范围：【不限/近5年】。\n请把概念拆成材料、结构、机理、性能四组术语，并生成检索计划预览。",
    },
    {
        "id": "author_team",
        "title": "作者 / 团队",
        "description": "追踪作者或团队，要求同名消歧依据。",
        "text": "请追踪【作者姓名/ORCID/团队/机构】的研究工作。\n关注主题：【主题】。\n时间范围：【不限/近5年/起止年份】。\n需要区分同名作者，并显示消歧依据。\n先生成检索计划预览，不要直接检索。",
    },
    {
        "id": "paper_comparison",
        "title": "论文对比",
        "description": "围绕两篇论文找可对比文献，先定比较维度。",
        "text": "请围绕【论文 A】与【论文 B】查找可对比的文献。\n比较维度：【方法/数据/指标/结论/局限】。\n时间范围：【不限/起止年份】。\n语言：【不限/中文/英文】。\n先生成检索计划预览，不要直接检索。",
    },
]


@router.get("/templates")
def list_templates() -> dict:
    return {"templates": TEMPLATES, "note": "模板只填充可编辑文本，不直接提交检索。"}
