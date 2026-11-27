# Phase 1 最小实施方案

**目标：** 建立一个可启动、可重启、可恢复的本地骨架；完成“自然语言输入 → 检索计划预览 → 用户确认 → 未确认不得调用连接器”的闭环。  
**不包含：** 真实 OpenAlex/Crossref 检索、PDF 下载、Zotero 写入、翻译、GROBID、PaperQA2、ASReview、报告导出。  
**开工前提条件：** 用户批准 Phase 1 依赖安装；不修改 Zotero 数据；不调用 8765/第三方翻译。

---

## 1. 技术选型

| 层 | 采用 | 理由 |
|---|---|---|
| 前端 | React + TypeScript + Vite | 本机 Node 24.19 可用；适合表单/状态预览 |
| 后端 | FastAPI + Pydantic v2 | 结构化校验、OpenAPI、易写门禁 |
| 数据库 | SQLite | 单用户本地 MVP；无需额外服务 |
| 状态机 | 后端业务状态机 | 前端按钮不能替代后端门禁 |
| 测试 | pytest + httpx；Vitest（前端） | 直接覆盖状态机/API |
| 运行方式 | 两个 loopback 服务或单进程静态托管 | 只绑 127.0.0.1 |

**Python 环境：** 用 uv 固定 `3.12.14`，不调用 PATH 上的商店版 `python`。  
**Node 环境：** 固定 Node 24.19.0；pnpm lockfile 入库。  

---

## 2. 目录结构（最小）

```text
ResearchFlow/
├─ app/                      # React + TS
│  ├─ src/
│  │  ├─ pages/NewSearchPlan.tsx
│  │  ├─ pages/PlanPreview.tsx
│  │  ├─ components/
│  │  └─ api/client.ts
│  └─ package.json
├─ backend/
│  ├─ app/
│  │  ├─ main.py
│  │  ├─ api/plans.py
│  │  ├─ api/health.py
│  │  ├─ domain/plan_state.py
│  │  ├─ models/plan.py
│  │  ├─ services/plan_service.py
│  │  ├─ services/audit.py
│  │  └─ db/
│  ├─ migrations/
│  └─ pyproject.toml
├─ data/                     # 本项目自己的 SQLite/测试数据，不放进 E:\Zotero
│  ├─ researchflow.sqlite
│  └─ fixtures/
├─ logs/
├─ tests/
├─ docs/
└─ scripts/
```

---

## 3. 计划状态机

```text
draft
  └─(parse)→ preview_ready
preview_ready
  ├─(edit any restrictive field)→ preview_ready (revision + 1, confirmed_at = null)
  ├─(confirm)→ confirmed
  └─(cancel)→ cancelled
confirmed
  └─(create run)→ running (Phase 2 才真正调用连接器)
running
  ├─(done)→ completed
  ├─(error)→ failed
  └─(cancel)→ cancelled
failed/cancelled
  └─(new edit)→ preview_ready
```

**硬门禁：**

- `POST /api/search-runs` 只接受 `status=confirmed` 且 `confirmed_at` 非空的 plan。
- 修改 `terms`、`filters`、`scope`、`providers`、`inclusion_criteria`、`exclusion_criteria` 中任何一项，`plan_revision += 1`，`status=preview_ready`，`confirmed_at=null`。
- 前端不能只靠隐藏按钮；即使直接调 API，后端也必须拒绝。
- `confirmed` 只授权“检索”，不授权下载、上传、Zotero 写入、文件覆盖。

---

## 4. 最小数据模型

| 表 | 字段（最小） |
|---|---|
| `search_plans` | plan_id, user_request_original, research_question, scope_json, status, plan_revision, confirmed_at, created_at, updated_at |
| `search_plan_terms` | term_id, plan_id, concept_group, term, language, origin, enabled |
| `search_plan_filters` | filter_id, plan_id, field, operator, value_json, origin, restrictive, enabled, confirmed_by_user |
| `search_plan_assumptions` | assumption_id, plan_id, field, default_value, rationale, restrictive, user_choice |
| `search_plan_providers` | provider_id, plan_id, provider_name, enabled, capability_note |
| `audit_log` | action_id, actor, action, target, before_json, after_json, timestamp |
| `jobs` | job_id, type, input_json, status, error, started_at, ended_at |

**`scope_json` 示例语义：**

```json
{
  "date_range": {"mode": "unrestricted", "start": null, "end": null},
  "publication_types": {"mode": "unrestricted", "selected": []},
  "languages": {"mode": "unrestricted", "selected": []},
  "venue": {"mode": "unrestricted", "selected": []}
}
```

`mode=unrestricted` 必须在 UI 显示“不限，不构成排除”；不能把空数组解释成“排除所有”。

---

## 5. API 契约（Phase 1）

| 方法 | 路径 | 作用 | 关键规则 |
|---|---|---|---|
| GET | `/health` | 健康检查 | 返回 app/db 状态、版本 |
| POST | `/api/plans` | 保存原始输入，生成草稿 | 原样保存 `user_request_original` |
| POST | `/api/plans/{id}/parse` | 用固定 fixture/规则生成预览 | **不调用外部检索 API**；输出 assumptions、terms、filters、providers |
| GET | `/api/plans/{id}` | 读取计划 | 返回 revision/status/confirmed_at |
| PATCH | `/api/plans/{id}` | 编辑计划 | 任何限制性修改使确认失效 |
| POST | `/api/plans/{id}/confirm` | 确认当前 revision | 返回确认摘要；不能顺手检索 |
| POST | `/api/plans/{id}/cancel` | 取消草稿/确认 | 保留已完成记录 |
| POST | `/api/search-runs` | 创建检索执行 | 未确认返回 409；Phase 1 只创建 job，不调用真实来源 |
| GET | `/api/audit` | 查看审计 | 不返回密钥/全文 |
| GET | `/api/plans/{id}/preview` | 获取预览摘要 | 包含实际查询式占位/来源清单 |

**Phase 1 的“解析”可以是确定性规则 + 固定 fixture**，不能假装是真实 AI 解析。若加入 AI，必须记录模型/提示版本，并提供“未配置时使用规则”的降级路径。

---

## 6. 前端页面

### 6.1 新建检索任务

- 自然语言输入框（原样保存）
- 模板按钮：高质量综述 / 综述+研究论文 / 材料-机制 / 作者团队 / 论文对比
- 结构化字段：
  - 研究主题、研究对象
  - 文献类型（综述/系统综述/研究论文/方法论文/不限）
  - 时间范围（不限/自定义/近3/5/10年）
  - 语言（不限/中文/英文/其他）
  - 期刊/指标（默认不启用）
  - 作者/团队
  - 数据来源（OpenAlex/Crossref/Unpaywall/CORE/Semantic Scholar，Phase 1 只展示能力，不执行）
  - 纳入/排除条件
- `解析并生成检索计划预览` 按钮

### 6.2 预览页

必须显示：

- 研究问题（可编辑）
- 用户明确条件（标“用户指定”）
- 默认假设（标“不限/默认，不构成排除”）
- 系统建议但未启用（标“建议，待确认”，默认关闭）
- 概念组/术语/同义词/英文表达（可增删改）
- 每个来源的查询式占位
- 纳入/排除/排序分开显示
- 来源能力/覆盖缺口
- 执行摘要

按钮：`编辑条件`、`修改此项`、`移除术语`、`恢复当前项默认`、`保存为模板`、`确认并开始检索`、`取消`。

### 6.3 确认摘要

二次确认必须显示：来源、实际查询式、限制性条件、执行范围。  
文案必须明确：**确认检索 ≠ 授权下载全文/上传 PDF/写 Zotero/覆盖文件**。

---

## 7. 自动化验收

### 7.1 后端单元/集成测试

1. 未确认 plan 调用 `/api/search-runs` → 409。
2. 修改任一限制性字段 → revision +1、status 回到 preview_ready、confirmed_at 清空。
3. 仅修改非限制性展示字段（如备注）→ 不使确认失效（需在 schema 中明确分类）。
4. 未指定语言 → `mode=unrestricted`，不是 `en`。
5. 未指定时间 → `mode=unrestricted`，不是近五年。
6. 未指定文献类型 → `mode=unrestricted`；只有用户明确说“综述”才选中综述。
7. 排除列表默认为空；不能暗中加 JCR Q1/英文/近五年。
8. 原始输入原样保存，不被规范化覆盖。
9. 审计日志记录 confirm/edit/cancel；不记录密钥/全文。
10. 重启后 plan 状态/版本可恢复。

### 7.2 前端测试

1. 不填语言时显示“不限”。
2. 改动条件后，确认按钮状态失效/需重新确认。
3. 确认摘要中显示“检索授权范围”。
4. 键盘可操作；状态不只靠颜色。

### 7.3 安全/文件测试

1. 原始 PDF 哈希基线不变（用测试 PDF，不碰用户 PDF）。
2. 未配置密钥时，日志不出现密钥占位符以外的内容。
3. `/health` 不泄露路径/密钥。
4. 服务只监听 127.0.0.1。

---

## 8. 里程碑

| 里程碑 | 内容 | 验收 |
|---|---|---|
| M1 | 项目脚手架、健康检查、SQLite 初始化 | 启动/重启；`/health` 正常 |
| M2 | 计划 CRUD + 固定 fixture 解析 | 可生成预览；原始输入保留 |
| M3 | 状态机 + 修改失效 + 未确认门禁 | 自动化测试 1–10 通过 |
| M4 | 前端表单 + 预览 + 确认摘要 | 手动走通一条“综述”样例；不改真实库 |

---

## 9. Phase 1 明确不做

- 不调用 OpenAlex/Crossref/Unpaywall/CORE/Semantic Scholar。
- 不下载 PDF；不读用户 PDF。
- 不写 Zotero；不创建 collection/item。
- 不启动 GROBID/PaperQA2/ASReview。
- 不接 8765 翻译服务；不翻译。
- 不做 Word/Excel/PDF 导出。
- 不做“智能完成全部”一键按钮。

---

## 10. 验收映射

| PRD 要求 | Phase 1 证据 |
|---|---|
| 自然语言 + 结构化选项 + 模板 | 表单/模板/字段可保存 |
| 检索计划预览 | `/parse` 返回 assumptions/terms/filters/providers |
| 未确认不得检索 | 后端 409 测试 |
| 修改后确认失效 | revision/status/confirmed_at 测试 |
| 不暗中加筛选 | 未指定字段测试 + UI“不限” |
| 可重启/恢复 | SQLite 持久化 + 重启测试 |
| 密钥脱敏 | 审计/日志测试 |
| 原件哈希保护 | 测试 PDF 哈希基线 |
| 任务状态 | queued/running/succeeded/failed/cancelled + job 表 |

---

## 11. 开工顺序（用户批准后）

1. 建 `backend` + `app` 骨架，不装 GROBID/Docker。
2. 建 Python 3.12.14 venv 和 Node 依赖。
3. 先写状态机与测试，再写 UI。
4. 用固定样例跑通“综述”与“近五年研究论文”两条路径。
5. 输出启动说明、测试结果、未解决项；不接真实来源。

**Phase 1 的完成标准不是“页面好看”，而是：任何未确认的计划都无法触发连接器，任何修改都能让确认失效。**
