# 数据库结构（Phase 1）

**数据库：** `data/researchflow.sqlite`  
**迁移：** `backend/migrations/001_init.sql`（启动时 `init_db()` 用 `CREATE TABLE IF NOT EXISTS` 执行）  
**连接：** 每请求一个连接，`journal_mode=WAL`、`foreign_keys=ON`、`busy_timeout=5000`。

## 1. 表一览

| 表 | 作用 | 关键关系 |
|---|---|---|
| `search_plans` | 计划主表：原文、问题、主题、对象、范围、状态、revision、确认信息 | 1 计划 → N 术语/过滤器/假设/来源/run |
| `search_plan_terms` | 概念组与术语、语言、来源、启用状态 | `plan_id → search_plans`，级联删除 |
| `search_plan_filters` | 限制性条件：字段、操作符、值、来源、是否启用/确认 | 级联删除 |
| `search_plan_assumptions` | 默认假设：字段、默认值、原因、是否限制、用户选择 | 级联删除 |
| `search_plan_providers` | 来源与能力/局限、启用状态、执行模式 | 级联删除 |
| `audit_log` | 动作审计：actor、action、target、before/after、时间 | `target` 可为 plan/run id |
| `search_runs` | 运行记录：plan revision、确认时间、状态、连接器调用数、说明 | `plan_id → search_plans` |
| `jobs` | 任务占位：类型、输入、状态、错误、起止时间 | `run_id`（逻辑关联） |

## 2. 字段说明

### search_plans

| 字段 | 类型 | 说明 |
|---|---|---|
| `plan_id` | TEXT PK | `pln_` + 16 hex |
| `schema_version` | TEXT | 默认 `1.0` |
| `user_request_original` | TEXT | 用户原文，逐字保存 |
| `research_question` | TEXT | 可编辑研究问题 |
| `topic / object` | TEXT | 主题/研究对象 |
| `dimensions_json` | TEXT(JSON) | 关注维度数组 |
| `scope_json` | TEXT(JSON) | 时间/类型/语言/期刊/指标/作者/来源/全文偏好/排除/目的 |
| `inclusion_json / exclusion_json / sort_json` | TEXT(JSON) | 纳入/排除/排序 |
| `notes` | TEXT | 备注；修改不失效确认 |
| `status` | TEXT | `draft / preview_ready / confirmed / running / completed / failed / cancelled` |
| `plan_revision` | INTEGER | 每次限制性修改 +1 |
| `confirmed_at / confirmed_revision` | TEXT/INTEGER | 确认时间与确认时的 revision；修改后清空 |
| `parse_engine / parse_rule_version` | TEXT | `deterministic_rules` / `rules-2026.11.27` |
| `created_at / updated_at` | TEXT | ISO 8601（Asia/Shanghai） |

### search_plan_terms

`term_id`、`plan_id`、`concept_group`、`term`、`language`（zh/en/other）、`origin`（user_specified/user_implied/user_translation/system_suggestion）、`evidence`、`enabled`（0/1）、`sort_order`。

### search_plan_filters

`filter_id`、`plan_id`、`field`、`operator`、`value_json`、`origin`、`restrictive`、`enabled`、`confirmed_by_user`、`label`、`rationale`、`sort_order`。

### search_plan_assumptions

`assumption_id`、`plan_id`、`field`、`default_label`、`default_value`、`rationale`、`restrictive`、`user_choice`、`sort_order`。

### search_plan_providers

`provider_row_id`、`plan_id`、`provider_name`、`enabled`、`capability_note`、`limitation_note`、`execution_mode`（`disabled_in_phase1`）、`sort_order`。

### search_runs

`run_id`、`plan_id`、`plan_revision`、`confirmed_at`、`status`（Phase 1 只写 `queued`）、`execution_mode`、`connector_calls`（0）、`note`、`created_at`。

### jobs

`job_id`、`run_id`、`type`（`connector_execution`）、`input_json`、`status`（Phase 1 `blocked_in_phase1`）、`error`、`started_at`、`ended_at`。

### audit_log

`action_id`、`actor`（`local_user`）、`action`、`target`、`before_json`、`after_json`、`timestamp`。

## 3. 索引

- `idx_terms_plan(plan_id)`
- `idx_filters_plan(plan_id)`
- `idx_assumptions_plan(plan_id)`
- `idx_providers_plan(plan_id)`
- `idx_audit_target(target)`

## 4. 状态与约束

- 计划状态由应用层校验；SQLite 没有 CHECK 约束（便于后续阶段扩展）。
- `search_plan_*` 子表对 `search_plans` 使用 `ON DELETE CASCADE`。
- `search_runs` 没有级联删除；删除计划时必须先处理 run/job（当前无删除 API）。
- 不存储密码、API key、token、Cookie；审计写入前 `redact`。
- 时间统一 ISO 8601，时区 Asia/Shanghai。

## 5. 迁移与备份

- 当前只有 `001_init.sql`。后续迁移按 `002_*.sql` 递增，启动时按序执行（Phase 2 实现版本表）。
- 备份：停止服务后复制 `data/researchflow.sqlite` 即可；WAL 文件在运行中存在，复制前应停止服务或使用 SQLite backup API。
- 重置：停止服务 → 删除 `data/researchflow.sqlite` 及其 `-wal` / `-shm` 文件 → 重启；不触碰 Zotero 与 `data/originals`。

## 6. 数据保留

- 计划、术语、过滤器、审计、run 永久保留，直到用户手动重置。
- 原件目录 `data/originals/` 在 Phase 1 只创建、不写入；测试 fixture 位于临时目录。
- 日志 `logs/uvicorn.*.log` 只含 HTTP 访问与启动信息，不含请求体；可按需清理。
