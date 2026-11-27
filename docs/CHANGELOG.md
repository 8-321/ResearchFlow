# 变更记录

## 0.1.1 — 2026-11-27 — UI 精简

- 新建页压成“需求 / 条件 / 更多条件”三段，重复解释与“不会发生什么”列表移除。
- 预览页顶部只留 5 项摘要；限制条件、检索式、来源、纳入/排除、覆盖缺口、授权范围改为折叠项。
- 术语来源标签缩短为“原文 / 译名 / 建议”；确认弹窗折叠查询式与授权范围。
- 移动端隐藏重复导航和重复确认按钮；桌面与 390px 截图均无横向滚动。
- 测试仍为后端 30 passed、前端 11 passed；构建 JS 269.17 kB / gzip 82.75 kB。

## 0.1.0 — 2026-11-27 — Phase 1 骨架

### 新增

- FastAPI 本地服务：`/health`、`/api/preflight`、`/api/templates`、`/api/plans` 全套、`/api/search-runs`、审计与运行记录。
- SQLite 8 张表与 `001_init.sql`：计划、术语、过滤器、假设、来源、审计、run、job。
- 确定性规则解析：概念/术语、时间、语言、文献类型、排除、关注维度；不联网、不调模型。
- 查询式预览：OpenAlex、Crossref、Semantic Scholar、CORE、Unpaywall；逐来源字段说明与局限；全部 `not_executed=true`。
- 计划状态机与硬门禁：未确认/确认过期一律 409；限制性修改 revision+1 并清空确认。
- React 19 前端：新建页、实时摘要、计划预览、术语/过滤器/来源编辑、二次确认弹窗、运行记录、移动端底部确认条。
- 启动/停止/测试脚本；Playwright 截图脚本与 8 张证据截图。
- 文档：README、交付报告、架构、技术规格、数据库、API、安全、测试、限制、追踪矩阵、PRD 快照。

### 修订（交付前）

- 修复移动端顶栏：390px 下品牌名被 PHASE 徽章覆盖、导航被裁切；改为短标签 + ≤344px 纵向堆叠，重截图验证。
- 移除“关注维度”进入 filters 的误导展示；维度只影响研究问题与阅读重点。
- 查询式不再为“其他语言”生成非法 `language:other`；改为局限说明。
- `redact` 增加 `token=...` / `api_key: ...` 值级脱敏，并补测试。
- 增加任务创建失败回滚/重试测试、取消计划测试。

### 测试

- 后端 30 passed；前端 11 passed；`pnpm build` 通过（JS 275.31 kB / gzip 85.04 kB）。
- 端到端：0 console error；run=queued；connector_calls=0。

### 影响

- 只新增 `D:\科研\ResearchFlow` 下的文件；未改 Zotero、未安装 Zotero 插件、未调用外部 API、未写用户原件。

### 回滚

1. `powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1`
2. 删除 `data\researchflow.sqlite`（仅本项目计划数据）或整个 `D:\科研\ResearchFlow` 目录。
3. 如需回滚依赖：删除 `backend\.venv` 与 `app\node_modules`，不影响 Zotero 与论文文件。
