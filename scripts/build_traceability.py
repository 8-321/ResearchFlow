# -*- coding: utf-8 -*-
"""Generate docs/TRACEABILITY_MATRIX.xlsx for ResearchFlow Phase 1."""

from __future__ import annotations

from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "TRACEABILITY_MATRIX.xlsx"

HEADER_FILL = PatternFill("solid", fgColor="1F3A34")
HEADER_FONT = Font(color="FFFFFF", bold=True)
THIN = Side(style="thin", color="D8D2C4")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
WRAP = Alignment(wrap_text=True, vertical="top")

REQUIREMENTS = [
    ("R-001", "自然语言输入研究主题", "自然语言 + 结构化表单；原文逐字保存；规则解析", "内部计划模型 / rules.py", "test_original_request_is_preserved_verbatim；form.test.ts", "已通过", "backend/tests/test_plan_flow.py", "Phase 2 可接模型，保留规则兜底"),
    ("R-002", "检索计划预览后执行", "draft→preview_ready→confirmed；未确认建 run 409；修改失效", "plan_state.py / plan_service.py", "test_unconfirmed_plan_cannot_create_run；test_restrictive_edit_invalidates_confirmation", "已通过", "backend/app/domain/plan_state.py", "Phase 2 执行器"),
    ("R-003", "不暗中增加筛选条件", "默认假设表；origin/enabled/restrictive；未填=不限", "plan_service._build_assumptions/_build_filters", "test_high_quality_review_does_not_add_hidden_filters；test_rules_never_default_to_recent_years_or_english", "已通过", "docs/PHASE1_DELIVERY.md §4.1", "Phase 2 逐来源过滤器"),
    ("R-004", "提示词模板与结构化选项", "5 个模板只填充文本；结构化表单；保存模板仅 localStorage", "templates.py / NewPlan.tsx", "test_templates_are_editable_text_only；LiveSummary.test.tsx", "部分通过", "app/src/pages/NewPlan.tsx", "Phase 2 服务端模板表"),
    ("R-005", "高质量、全面找文献", "生成各来源检索式预览；不执行；标注字段语法与局限", "query_compiler.py", "test_query_compiler_adds_no_filters_when_none_specified；test_query_compiler_uses_explicit_date_and_language", "部分通过（仅预览）", "docs/ARCHITECTURE.md §6", "Phase 2 连接器 + 原始响应"),
    ("R-006", "最高权威/影响因子维度", "期刊指标仅作建议/展示，默认关闭；不生成未核验阈值", "filters: journal_metrics (system_suggestion)", "test_high_quality_review_does_not_add_hidden_filters", "未开始", "docs/KNOWN_LIMITATIONS.md", "Phase 2 官方指标源"),
    ("R-007", "合法下载全文", "未实现；无下载器；Unpaywall 仅显示不适用", "无", "无（Phase 1 不做）", "未开始", "docs/API_SPEC.md", "Phase 3"),
    ("R-008", "Zotero 管理", "未实现；不读 Local API、不写 SQLite", "无", "无（Phase 1 不做）", "未开始", "phase0/ENVIRONMENT_AUDIT.md", "Phase 5"),
    ("R-009", "原文+双语 PDF", "未实现翻译；已建立原件字节哈希保护测试", "无翻译器", "test_original_files_are_byte_identical", "部分通过（仅哈希保护）", "backend/tests/test_rules_and_gate.py", "Phase 6"),
    ("R-010", "红黄蓝批注", "未实现", "无", "无", "未开始", "docs/KNOWN_LIMITATIONS.md", "Phase 7"),
    ("R-011", "图表机制解释", "未实现", "无", "无", "未开始", "docs/KNOWN_LIMITATIONS.md", "Phase 7"),
    ("R-012", "多论文对比", "未实现", "无", "无", "未开始", "docs/KNOWN_LIMITATIONS.md", "Phase 8"),
    ("R-013", "研究空白/创新", "未实现", "无", "无", "未开始", "docs/KNOWN_LIMITATIONS.md", "Phase 8"),
    ("R-014", "科研绘图", "未实现", "无", "无", "未开始", "docs/KNOWN_LIMITATIONS.md", "Phase 9"),
    ("R-015", "Word/Excel 报告", "未实现", "无", "无", "未开始", "docs/KNOWN_LIMITATIONS.md", "Phase 10"),
]

TESTS = [
    ("backend", "pytest", "30", "cd backend; .\\.venv\\Scripts\\python -m pytest", "30 passed, 1 warning", "2026-11-27"),
    ("frontend", "vitest", "11", "cd app; pnpm test", "4 files / 11 tests passed", "2026-11-27"),
    ("build", "vite", "-", "cd app; pnpm build", "index 0.78 kB; CSS 31.18 kB; JS 275.31 kB (gzip 85.04 kB)", "2026-11-27"),
    ("e2e", "playwright-core + msedge", "1 flow", "cd app; node scripts/ui-shot.mjs", "8 screenshots; console_errors=[]; run=queued; connector_calls=0", "2026-11-27"),
]

EVIDENCE = [
    ("evidence/phase1/screenshots/01-new-plan.png", "桌面新建页", "514201"),
    ("evidence/phase1/screenshots/02-new-plan-filled.png", "桌面已填写", "526195"),
    ("evidence/phase1/screenshots/03-plan-preview.png", "桌面计划预览", "736447"),
    ("evidence/phase1/screenshots/04-confirm-dialog.png", "二次确认弹窗", "319061"),
    ("evidence/phase1/screenshots/05-confirmed-run.png", "已确认 + queued run", "759029"),
    ("evidence/phase1/screenshots/06-mobile-new-plan.png", "移动端新建页", "1090879"),
    ("evidence/phase1/screenshots/07-mobile-preview.png", "移动端预览全页", "1623504"),
    ("evidence/phase1/screenshots/08-mobile-preview-viewport.png", "移动端首屏", "244792"),
    ("evidence/phase1/screenshots/ui-run.json", "E2E 机器可读事实", "1703"),
    ("docs/PHASE1_DELIVERY.md", "交付报告", ""),
    ("docs/TEST_PLAN.md", "测试计划", ""),
    ("phase0/TECHNICAL_EVIDENCE.md", "Phase 0 技术证据", "15413"),
]


def style_sheet(ws, widths):
    for index, width in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(index)].width = width
    for cell in ws[1]:
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(vertical="center", horizontal="center", wrap_text=True)
        cell.border = BORDER
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = WRAP
            cell.border = BORDER
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions


def main():
    wb = Workbook()

    ws = wb.active
    ws.title = "需求追踪"
    ws.append(["需求ID", "用户要求", "Phase 1 实现", "技术依据", "测试/证据", "验收状态", "代码/路径", "后续阶段"])
    for row in REQUIREMENTS:
        ws.append(row)
    style_sheet(ws, [10, 24, 40, 30, 42, 18, 34, 22])

    ws2 = wb.create_sheet("测试摘要")
    ws2.append(["层", "工具", "数量", "命令", "结果", "日期"])
    for row in TESTS:
        ws2.append(row)
    style_sheet(ws2, [12, 24, 10, 50, 58, 14])

    ws3 = wb.create_sheet("证据清单")
    ws3.append(["路径", "内容", "字节数"])
    for row in EVIDENCE:
        ws3.append(row)
    style_sheet(ws3, [60, 40, 12])

    OUT.parent.mkdir(parents=True, exist_ok=True)
    wb.save(OUT)
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
