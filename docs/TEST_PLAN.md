# 测试计划（Phase 1）

## 1. 原则

- 先测“不会发生什么”：未确认不检索、未指定不排除、确认后不下载/不写 Zotero。
- 所有测试使用临时数据目录（`tests/conftest.py` 设置 `RESEARCHFLOW_DATA_DIR`），不碰真实库、不碰 Zotero。
- 网络测试用 socket 断言，证明完整流程零外连。
- UI 测试用真实后端 + 本机 Edge（Playwright），不是 mock。

## 2. 测试分层

| 层 | 工具 | 数量 | 范围 |
|---|---|---:|---|
| 后端单元/集成 | pytest + FastAPI TestClient | 30 | 健康、解析、门禁、状态机、审计、事务、重启 |
| 前端单元/组件 | Vitest + Testing Library | 11 | 表单序列化、实时摘要、确认弹窗、预览交互 |
| 端到端 | Playwright + msedge | 1 条主流程 + 8 张截图 | 填写→解析→预览→确认→queued run |
| 人工验收 | 浏览器 | 按清单 | 文案、布局、移动端、授权边界 |

## 3. 运行命令

```powershell
cd D:\科研\ResearchFlow
powershell -ExecutionPolicy Bypass -File .\scripts\test-all.ps1
```

单独：

```powershell
cd backend
.\.venv\Scripts\python -m pytest

cd ..\app
pnpm test
pnpm build
```

## 4. 后端测试清单（30）

### test_health.py（5）

- `test_health_does_not_leak_paths_or_secrets`：`/health` 不含 sqlite 文件名、C:\/D:\ 路径、api_key。
- `test_security_headers`：`nosniff`、`no-store`。
- `test_preflight_is_read_only_and_lists_expected_items`：只读、三项预检、`connectors_enabled=false`。
- `test_templates_are_editable_text_only`：5 个模板、只填充不执行。
- `test_redact_masks_inline_secret_values`：`token=...`、`api_key: ...` 被替换，普通文本保留。

### test_plan_flow.py（15）

- 原文逐字保留；
- 高质量综述不暗加近五年/英文/Q1；
- 近五年 → 明确起止；
- 排除条件不变成已选类型；
- 缺主题 422；
- 未确认建 run 409；
- 确认必须勾选两项；
- 确认后建 run：`connector_calls=0`、`execution_mode=disabled_in_phase1`、重复 409；
- 限制性编辑失效；
- 仅改 notes 不失效；
- 术语开关失效；
- 来源开关重建查询式；
- 审计记录动作并脱敏；
- 重启恢复；
- 取消后不能建 run 且审计有 `plan.cancel`。

### test_rules_and_gate.py（9）

- 不限 ≠ 空排除；
- 无指定条件时查询式无 filter；
- 显式时间/语言/类型进入查询式；
- 引号转义；
- 规则不默认近五年/英文；
- 完整流程 socket 零外连；
- 原件字节哈希不变；
- 对象片段不产生额外概念（“膜”不误匹配）；
- “其他语言”不生成非法 `language:other`。

### test_failure_recovery.py（1）

- `test_run_creation_failure_rolls_back_and_retry_succeeds`：在 run.create 审计前注入异常 → run/job 回滚、计划仍 confirmed、重试成功且只有 1 条 run。

## 5. 前端测试清单（11）

| 文件 | 数量 | 覆盖 |
|---|---:|---|
| `src/lib/form.test.ts` | 4 | 结构化表单序列化、未填=不限、数字/年份边界 |
| `src/components/LiveSummary.test.tsx` | 2 | 实时摘要显示不限/已选、模板提示 |
| `src/components/ConfirmDialog.test.tsx` | 1 | 未勾选不能确认、授权边界文案 |
| `src/pages/PlanPreview.test.tsx` | 4 | 未执行标签、默认/不限、失效横幅、术语开关、确认弹窗不直接 run |

## 6. 端到端脚本

`app/scripts/ui-shot.mjs`：

1. 1440×1000 打开新建页，截 01；
2. 填自然语言 + 主题 + 对象 + 综述 + 近5年 + 英文，截 02；
3. 提交 → 预览，截 03；
4. 390×844 移动端新建页/预览/首屏，截 06–08；
5. 打开确认弹窗，截 04；
6. 勾选并确认 → 建 run，截 05；
7. 读取 API 事实写 `ui-run.json`，断言 console error 为空。

运行前提：8788 已启动；本机 Edge；`playwright-core` 已安装。

```powershell
cd D:\科研\ResearchFlow\app
node scripts/ui-shot.mjs
```

## 7. 人工验收清单

- [ ] 只输入“帮我找某领域的高质量综述”：时间不限、语言不限、排除为空、期刊指标未启用。
- [ ] 只输入“找近五年的研究论文”：时间显示明确起止，类型=原创研究论文。
- [ ] 修改研究问题/术语/过滤器/来源：出现“原确认已失效”，revision+1。
- [ ] 未确认时点“确认并开始检索”：按钮不可用或 409。
- [ ] 确认后运行记录显示“已排队（未执行）”、0 连接器调用。
- [ ] 确认弹窗明确“不下载/不上传/不写 Zotero/不覆盖文件”。
- [ ] 390px、360px、320px 无横向滚动、无文字重叠、底部确认条不挡内容。
- [ ] 刷新/重启服务后计划、术语、过滤器、审计仍在。
- [ ] 合规横幅只提示 Sci-Hub/autoconfig/8765，不执行任何操作。

## 8. 未测 / 不能测

- 真实 OpenAlex/Crossref/S2/CORE/Unpaywall 请求、分页、速率、重试、字段映射（Phase 2）。
- 任务执行器 `running→failed→retry`、取消中断（Phase 2）。
- 全文下载、原件哈希登记、Zotero 写入、翻译、批注、报告导出（Phase 3+）。
- 多用户/鉴权/局域网访问（不在 Phase 1 范围）。
- 真实 AI 解析质量（Phase 1 用确定性规则，不调模型）。
