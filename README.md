# ResearchFlow

在线演示（示例数据，不联网）：https://8-321.github.io/ResearchFlow/

本地版：`http://127.0.0.1:5173`（需同时启动后端）。

本地优先科研工作站。**当前交付 Phase 1 骨架**：把自然语言 / 结构化需求变成可编辑、可复核的检索计划；用户二次确认后只创建一条“已排队、未执行”的运行记录。

## 现在能做什么

- 自然语言 + 结构化选项 + 5 个提示词模板，汇总为同一份检索计划。
- 规则解析（不联网、不调用 AI）：主题、研究对象、时间、语言、文献类型、关注维度、排除条件。
- 计划预览：概念组与术语、默认假设、过滤器与来源、各来源检索式、纳入/排除/排序、覆盖缺口。
- 二次确认：必须勾选“我确认本次检索计划”并知悉授权范围；确认检索不等于授权下载/上传/写 Zotero/覆盖文件。
- 修改限制性条件会自动 `plan_revision + 1` 并让确认失效；未确认创建任务返回 409。
- 审计日志、密钥脱敏、只读合规预检、重启后恢复。
- 界面为近黑底、暖白字、橙色单强调的编辑风；默认全用大白话，专业来源、检索式、指标、纳入/排除收进“高级设置”。

## 明确不做（Phase 1）

不调用 OpenAlex / Crossref / Semantic Scholar / CORE / Unpaywall；不下载 PDF；不写 Zotero；不读取 Zotero 数据库内容；不调用 `127.0.0.1:8765`；不覆盖任何原件。连接器统一显示 `disabled_in_phase1`，运行记录 `connector_calls=0`。

## 启动

前置：Windows；`backend\.venv` 已存在；Node 24 + pnpm 已安装。

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

脚本会后台启动 `http://127.0.0.1:8788/`，等待健康检查通过后打开浏览器。

- 停止：`powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1`
- 日志：`logs\uvicorn.out.log`、`logs\uvicorn.err.log`
- 手动启动（调试）：`cd backend; .\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8788`
- 前端开发：`cd app; pnpm dev`（5173，`/api` 代理到 8788）

## 测试

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\test-all.ps1
```

单独执行：

- 后端：`cd backend; .\.venv\Scripts\python -m pytest -q` → **30 passed**
- 前端：`cd app; pnpm test` → **12 passed**
- 构建：`cd app; pnpm build` → index 0.78 kB / CSS 33.95 kB / JS 272.06 kB（gzip 83.88 kB）

## 目录

```
ResearchFlow/
├─ backend/            FastAPI + SQLite + 规则解析/状态机/查询式预览
│  ├─ app/
│  ├─ migrations/      001_init.sql
│  ├─ tests/           30 个后端测试
│  └─ .venv/           Python 3.12.14
├─ app/                React 19 + TypeScript + Vite 7
│  ├─ src/
│  ├─ scripts/         ui-shot.mjs（Playwright 截图）
│  └─ dist/            构建产物，由后端静态托管
├─ data/               researchflow.sqlite、originals/
├─ docs/               交付文档
├─ evidence/phase1/    截图与 ui-run.json
├─ phase0/             Phase 0 环境审计与技术证据
├─ logs/               uvicorn 日志
└─ scripts/            start / stop / test-all / ui-shot
```

## GitHub

- 仓库：https://github.com/8-321/ResearchFlow（private）
- CI：后端 pytest + 前端 vitest/build，见 `.github/workflows/ci.yml`
- 克隆、启动、Pages 限制与回滚：`docs/GITHUB.md`
- 注意：`app/dist` 不入库，克隆后先 `cd app; pnpm install; pnpm build`

## 文档

- `docs/PHASE1_DELIVERY.md`：Phase 1 交付报告、验收映射、测试与截图证据。
- `docs/ARCHITECTURE.md`：模块边界、调用链、数据流、本地/外部边界。
- `docs/TECHNICAL_SPEC.md`：解析规则、查询式编译、状态机、前端交互。
- `docs/DATABASE_SCHEMA.md`：表、字段、索引、迁移与保留策略。
- `docs/API_SPEC.md`：本地 API 路由、请求/响应、错误码。
- `docs/SECURITY.md`：监听范围、CORS、密钥、文件权限、外部数据边界。
- `docs/TEST_PLAN.md`：单元/集成/回归/人工验收方法与未测项。
- `docs/KNOWN_LIMITATIONS.md`：当前未实现、未验证与风险。
- `docs/CHANGELOG.md`：版本、变更、影响与回滚。
- `docs/TRACEABILITY_MATRIX.xlsx`：需求 ID → 实现 → 测试 → 验收状态。
- `docs/PRD.md`：2026-11-26 PRD 快照（原文权威版本路径与 SHA-256 见文件头）。
- `phase0/`：环境审计、插件兼容性、依赖矩阵、风险登记、技术证据。

## 演示与证据

- 演示计划：`http://127.0.0.1:8788/#/plans/pln_5b08bd292a9d4d35`（已确认 revision 1；运行 `run_420362872c194639` 状态 `queued`）。
- 截图：`evidence/phase1/screenshots/`（01–08，桌面 + 移动端）。
- 本轮风格调研与改版证据：`evidence/research/ANBOT_STYLE.md`、`evidence/research/PLAIN_LANGUAGE.md`、`evidence/research/anbot-v2/`、`evidence/research/plain-v1/`。
- 机器可读事实：`evidence/phase1/screenshots/ui-run.json`（0 console error、0 连接器调用）。
- 哈希清单：`evidence/phase1/MANIFEST.json`（截图、构建产物、数据库、文档的 SHA-256）。

## 重置

只重置本项目数据（不碰 Zotero、不碰原件）：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1
Remove-Item .\data\researchflow.sqlite* -Force
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

## Phase 2 入口

1. 接入 OpenAlex / Crossref / Unpaywall DOI 查询连接器，保存原始响应、分页、重试与速率。
2. 把排除条件编译为各来源语法或后置过滤，并逐来源核验。
3. 引入真实任务执行器：`queued → running → completed/failed`，失败可重试；补任务失败/恢复端到端测试。
4. 在单独授权下实现全文获取、原件哈希登记、Zotero 写入预览。
