# ResearchFlow Phase 1 交付报告

**交付日期：** 2026-11-27  
**阶段：** Phase 1 — 项目骨架和安全基建  
**状态：** 可运行骨架已交付；真实检索连接器、全文获取和 Zotero 写入均未启用。

---

## 1. 交付结论

Phase 1 的范围是“把需求变成可复核的检索计划，并在用户确认前不执行任何检索”。本轮已经跑通：

1. 自然语言 + 结构化选项 + 模板 → 同一份 SQLite 检索计划；
2. 规则解析（不联网、不调用 AI）→ 可编辑的计划预览；
3. 用户二次确认 → 创建 `queued` 运行记录，`connector_calls=0`；
4. 任何限制性修改 → `plan_revision + 1`、清空确认、再次创建任务返回 409；
5. 重启后计划、术语、过滤器、审计日志均可恢复；
6. 桌面与移动端 UI 全流程通过，浏览器控制台 0 error。

**没有发生的行为：** 没有调用 OpenAlex / Crossref / Semantic Scholar / CORE / Unpaywall；没有下载 PDF；没有写 Zotero；没有读取 Zotero 数据库；没有调用 `127.0.0.1:8765`；没有覆盖用户原件。

---

## 2. 交付物

| 路径 | 内容 |
|---|---|
| `backend/` | FastAPI 服务、规则解析、状态机、SQLite、查询式预览、30 个测试 |
| `app/` | React 19 + TypeScript + Vite 7 前端；`dist/` 由后端静态托管 |
| `data/researchflow.sqlite` | 当前演示库（1 个已确认计划 + 1 条 queued 运行） |
| `scripts/start.ps1` / `stop.ps1` | 一键后台启停，健康检查 + 浏览器打开 |
| `scripts/test-all.ps1` | 后端测试 + 前端测试 + 生产构建 |
| `evidence/phase1/screenshots/` | 8 张 UI 截图 + `ui-run.json` |
| `docs/` | 架构、技术规格、数据库、API、安全、测试、限制、变更、追踪矩阵 |
| `phase0/` | Phase 0 环境审计、插件兼容性、依赖矩阵、风险、技术证据 |

---

## 3. 运行方式

```powershell
cd D:\科研\ResearchFlow
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

- 地址：`http://127.0.0.1:8788/`
- 停止：`powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1`
- 日志：`logs\uvicorn.out.log` / `logs\uvicorn.err.log`
- 只监听回环地址 `127.0.0.1`；不对外网开放。

---

## 4. PRD Phase 1 验收映射

PRD 原文（§10 Phase 1）：

> 验收：首次启动、重启、任务失败/恢复、密钥脱敏、原件哈希保护均通过；表单输入可转为计划预览；编辑计划会使确认失效；未确认计划不能调用检索连接器。

| 验收项 | 结果 | 证据 |
|---|---|---|
| 首次启动 | 通过 | 空数据目录自动建库；`GET /health` 返回 `status=ok`、`db.ok=true`；`scripts/start.ps1` 健康检查通过后打开浏览器 |
| 重启恢复 | 通过 | `test_plan_survives_restart`：确认后关闭并重新创建 TestClient，计划仍为 `confirmed`、`confirmed_revision=plan_revision` |
| 任务失败/恢复 | 通过（Phase 1 范围） | Phase 1 无执行器；`test_run_creation_failure_rolls_back_and_retry_succeeds` 在 `run.create` 审计写入前注入异常，验证 run/job 全部回滚、计划仍 confirmed、重试成功且只有 1 条 run。执行器级 `running→failed→retry` 属 Phase 2，已列入 Known Limitations |
| 密钥脱敏 | 通过 | `test_audit_log_records_actions_and_redacts_secrets`：含 `token=` 的输入不进入审计日志；`util.redact` 递归清理 key 名含 api_key/token/secret/password/authorization 的字段 |
| 原件哈希保护 | 通过 | `test_original_files_are_byte_identical`：写入 fixture PDF 后跑完整确认/建任务流程，前后 SHA-256 相同、字节完全相同；Phase 1 没有任何写原件的代码路径 |
| 表单输入可转为计划预览 | 通过 | 浏览器端到端截图 01→05；30 个后端测试覆盖创建、解析、编辑、确认、建 run |
| 编辑计划会使确认失效 | 通过 | `test_restrictive_edit_invalidates_confirmation`、`test_term_toggle_invalidates_confirmation`：状态回到 `preview_ready`、`confirmed_at=null`、revision+1；仅改 `notes` 不失效 |
| 未确认计划不能调用检索连接器 | 通过 | `test_unconfirmed_plan_cannot_create_run` 返回 409 `plan_not_confirmed`；`test_confirmed_plan_creates_zero_connector_calls` 断言 `connector_calls=0`、`execution_mode=disabled_in_phase1`；`test_no_outbound_network_during_full_flow` 把 socket 连接替换为断言，完整流程无任何外连 |

### 4.1 PRD §3.2 A 类交互验收

| 验收句 | 结果 | 证据 |
|---|---|---|
| “高质量综述”不得自动加近五年/英文/JCR Q1 | 通过 | `test_high_quality_review_does_not_add_hidden_filters`：`date.mode=unrestricted`、`languages=[]`、排除为空、期刊指标未启用 |
| “近五年”必须解释为明确起止 | 通过 | `test_last_five_years_research_article`：2022–2026（按运行年份计算）写入 `scope.date_range` 与过滤器标签 |
| 未提语言必须显示“不限” | 通过 | 同一测试断言 `languages.mode=unrestricted`；UI 显示“不限” |
| 未提排除条件时排除列表为空 | 通过 | 多个测试断言 `exclusion_criteria == []` |
| “优先高水平期刊”只能形成排序建议 | 通过 | 期刊指标过滤器默认 `enabled=false`、`origin=system_suggestion`、label 为“建议，待确认” |
| 修改限制性条件后确认失效 | 通过 | 见上一节 |
| 未确认不得调用检索 API | 通过 | 见上一节 |
| 确认后不得自动下载/上传/写 Zotero | 通过 | 无连接器、无下载器、无 Zotero 客户端代码；授权范围在确认弹窗与 API `authorization` 中明示 |
| 取消后停止尚未发起的请求 | 通过（无请求可停） | `test_cancel_plan_blocks_run_and_is_audited`：取消后状态 `cancelled`，再建任务 409，审计包含 `plan.cancel`；Phase 1 从未发起来源请求 |

---

## 5. 测试结果

### 5.1 后端

命令：

```powershell
cd D:\科研\ResearchFlow\backend
.\.venv\Scripts\python -m pytest
```

结果：`30 passed, 1 warning in 1.20s`（warning 为 Starlette 对 httpx 的弃用提示，不影响结果）。

分布：

| 文件 | 数量 | 覆盖 |
|---|---:|---|
| `tests/test_health.py` | 5 | 健康检查不泄露路径/密钥、响应头、只读预检、模板只填充 |
| `tests/test_plan_flow.py` | 15 | 原文保留、默认不限、近五年、排除、409 门禁、确认、0 连接器调用、修改失效、审计脱敏、重启恢复、取消 |
| `tests/test_rules_and_gate.py` | 9 | 不限≠排除、查询式无隐性 filter、显式时间/语言、引号转义、规则不默认近五年/英文、无外连、原件哈希、概念组去重、其他语言不生成非法参数 |
| `tests/test_failure_recovery.py` | 1 | 任务创建事务失败回滚 + 重试成功 |

### 5.2 前端

命令：`cd app; pnpm test`  
结果：`4 test files passed，11 tests passed`（form 4、LiveSummary 2、ConfirmDialog 1、PlanPreview 4）。

### 5.3 构建

命令：`cd app; pnpm build`  
结果：`tsc --noEmit && vite build` 通过；39 modules transformed。

| 产物 | 大小 | gzip |
|---|---:|---:|
| `dist/index.html` | 0.78 kB | 0.53 kB |
| `dist/assets/index-*.css` | 26.71 kB | 5.97 kB |
| `dist/assets/index-*.js` | 269.17 kB | 82.75 kB |

---

## 6. UI 端到端证据

截图目录：`D:\科研\ResearchFlow\evidence\phase1\screenshots\`  
机器可读事实：`ui-run.json`

| 文件 | 内容 |
|---|---|
| `01-new-plan.png` | 空表单，右侧实时摘要，明确“未填写=不限” |
| `02-new-plan-filled.png` | 填入自然语言 + 主题 + 对象 + 综述 + 近5年 + 英文 |
| `03-plan-preview.png` | 计划预览：顶部 5 项摘要 + 术语；条件、检索式、来源、纳入/排除、覆盖缺口、授权范围均折叠 |
| `04-confirm-dialog.png` | 二次确认弹窗，必须勾选才可确认 |
| `05-confirmed-run.png` | 已确认 + queued 运行记录 + 0 连接器调用 |
| `06-mobile-new-plan.png` | 390px 移动端新建页 |
| `07-mobile-preview.png` | 390px 移动端计划预览全页 |
| `08-mobile-preview-viewport.png` | 移动端首屏 + 底部固定确认条 |

最终一次运行事实（`ui-run.json`）：

- `plan_id = pln_5b08bd292a9d4d35`
- `status = confirmed`，`revision = 1`
- `run_id = run_420362872c194639`，`status = queued`
- `connector_calls = 0`，`execution_mode = disabled_in_phase1`
- `console_errors = []`
- 8 张截图，共 1,961,304 字节
- 横向溢出检查：桌面 1440/1440、移动 390/390（scrollWidth/clientWidth）
- 哈希清单：`evidence/phase1/MANIFEST.json`（8 张截图 + ui-run.json + 构建产物 + 数据库 + 14 份文档的 SHA-256）

2026-11-27 UI 精简：新建页压成“需求 / 条件 / 更多条件”三段；预览页只保留 5 项摘要和术语，其余进入可展开项；确认弹窗折叠查询式与授权范围。移动端隐藏重复导航与重复确认按钮，底部固定条只保留一个主操作。重新构建和截图后，桌面与 390px 均无横向滚动。

---

## 7. 已知缺口

详见 `docs/KNOWN_LIMITATIONS.md`。与 Phase 1 验收直接相关的三条：

1. **执行器未实现**：run 只会停在 `queued`，`jobs.status=blocked_in_phase1`。失败/恢复只验证到“任务创建事务失败→回滚→重试”；`running→failed→retry` 必须在 Phase 2 接入执行器后补测。
2. **排除条件未编译**：`exclusion_criteria` 已保存、显示并计入覆盖缺口，但没有生成各来源的 NOT/后置过滤；Phase 2 必须逐来源核验。
3. **解析器是确定性规则，不是 AI**：内置约 45 个材料领域概念与中英术语；领域外主题需要用户手动补充术语。没有调用任何模型。

---

## 8. 环境恢复

如果 `backend\.venv` 丢失：

```powershell
cd D:\科研\ResearchFlow\backend
$env:UV_DEFAULT_INDEX = "https://pypi.tuna.tsinghua.edu.cn/simple"
uv venv --python 3.12
uv sync --group dev
```

前端依赖：

```powershell
cd D:\科研\ResearchFlow\app
$env:npm_config_registry = "https://registry.npmmirror.com"
pnpm install
```

> 本机没有 Java / Docker / WSL；Phase 1 不需要它们。Zotero 10.0.8、Local API、插件审计结果见 `phase0/ENVIRONMENT_AUDIT.md`。

---

## 9. Phase 2 前置

1. 连接器：OpenAlex / Crossref / Unpaywall DOI 查询；schema 验证、分页、速率、重试、原始响应落库。
2. 执行器：`queued → running → completed/failed`，失败可重试，取消能中止；补端到端失败/恢复测试。
3. 查询式：排除条件、期刊 source ID、作者消歧、指标后置过滤逐来源核验。
4. 全文：合法 OA 定位、下载授权、原件哈希登记、只读原件策略。
5. Zotero：先只读预览，再单独授权写入；写后验证，不覆盖已有条目/附件。
