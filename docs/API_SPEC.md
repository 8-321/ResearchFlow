# 本地 API 规格（Phase 1）

**Base URL：** `http://127.0.0.1:8788`  
**Content-Type：** `application/json; charset=utf-8`  
**鉴权：** 无（本地单用户；只监听回环地址）  
**CORS：** 允许 `http://127.0.0.1:5173`、`http://localhost:5173`、`http://127.0.0.1:4173`、`http://localhost:4173`。

## 1. 错误格式

所有领域错误：

```json
{
  "error": {
    "code": "plan_not_confirmed",
    "message": "计划尚未确认。未确认的计划不得调用任何检索连接器。"
  }
}
```

| HTTP | code | 触发 |
|---:|---|---|
| 404 | `plan_not_found` | 计划不存在 |
| 404 | `term_not_found` | 术语不存在 |
| 404 | `filter_not_found` | 过滤器不存在 |
| 404 | `provider_not_found` | 来源不存在 |
| 404 | `run_not_found` | 运行记录不存在 |
| 409 | `plan_not_confirmed` | 未确认或确认已失效 |
| 409 | `confirmation_stale` | confirmed_revision 与当前 revision 不一致 |
| 409 | `not_confirmable` | 非 preview_ready 计划尝试确认 |
| 409 | `not_cancellable` | completed/cancelled 计划取消 |
| 409 | `run_already_exists` | 已有 queued/running run |
| 409 | `plan_running` | 执行中尝试解析/确认（Phase 2） |
| 422 | `confirmation_incomplete` | 确认时未勾选两项 |
| 422 | `topic_required` | 无法识别研究主题 |
| 422 | Pydantic 校验错误 | 字段类型/长度/枚举不合法 |

## 2. 健康与预检

### GET /health

响应（无路径、无密钥）：

```json
{
  "status": "ok",
  "app_version": "0.1.0",
  "phase": "1",
  "time": "2026-11-27T12:32:58+08:00",
  "db": {"ok": true},
  "bind": {"host": "127.0.0.1", "loopback_only": true},
  "connectors": {"enabled": false, "mode": "disabled_in_phase1"},
  "parse_rule_version": "rules-2026.11.27"
}
```

### GET /api/preflight

只读检查三项：`zotero.scihub`、`zotero.autoconfig`、`local.sentence_pair`。返回 `mode=read_only`、`blocking`、`items`、`connector_enabled=false`，并明确“未修改 Zotero”。

### GET /api/templates

返回 5 个模板：`id / title / description / text`；`note` 说明“模板只填充文本，不执行检索”。

## 3. 计划

### POST /api/plans → 201

请求：

```json
{
  "user_request_original": "围绕纤维素基摩擦纳米发电机，寻找近五年高质量综述……",
  "structured": {
    "topic": "纤维素基摩擦纳米发电机",
    "object": "纤维素纳米纤维薄膜",
    "literature_types": ["review"],
    "date_mode": "last_5",
    "languages": ["en"],
    "dimensions": ["结构", "机理", "应用"],
    "providers": ["OpenAlex", "Crossref"]
  },
  "template_id": null
}
```

响应：`PlanOut`（初始 `status=draft`，术语/过滤器为空，`requires_user_confirmation=true`）。

### POST /api/plans/{plan_id}/parse

请求体可为空，或传 `StructuredInput`（前端会传，以便合并表单值）。  
响应：解析后的 `PlanOut`（`status=preview_ready`，`plan_revision` +1）。  
主题为空 → 422 `topic_required`。

### GET /api/plans?limit=20

返回最近计划摘要：`plan_id / status / plan_revision / topic / research_question / user_request_original / confirmed_at / created_at / updated_at`。

### GET /api/plans/{plan_id}

返回完整 `PlanOut`：

- `terms`：概念组、术语、语言、来源、证据、启用状态；
- `filters`：限制性条件与来源/启用/确认；
- `assumptions`：默认假设；
- `providers`：来源、能力、局限、执行模式；
- `query_previews`：每来源检索式、语法说明、局限、`not_executed=true`；
- `coverage_gaps / warnings / authorization / scope / dimensions`。

### PATCH /api/plans/{plan_id}

可改：`research_question / topic / object / scope / inclusion_criteria / exclusion_criteria / notes`。  
限制性字段修改 → `status=preview_ready`、`confirmed_at=null`、`plan_revision+1`；仅 `notes` 不失效。

### 术语

- `POST /api/plans/{plan_id}/terms`（201）：`concept_group / term / language / origin`。
- `PATCH /api/plans/{plan_id}/terms/{term_id}`：`term / enabled`。
- `DELETE /api/plans/{plan_id}/terms/{term_id}`。

启用/停用术语、改术语文本都会让确认失效。

### 过滤器

`PATCH /api/plans/{plan_id}/filters/{filter_id}`：`enabled / value / confirmed_by_user`。  
启用/关闭过滤器会让确认失效。

### 来源

`PATCH /api/plans/{plan_id}/providers/{provider_row_id}`：`{"enabled": true|false}`。  
切换来源会重建 `query_previews` 并让确认失效。

### 确认

`POST /api/plans/{plan_id}/confirm`：

```json
{"confirmed_by_user": true, "acknowledged_scope": true}
```

- 两项任一为 false → 422 `confirmation_incomplete`。
- 非 `preview_ready` → 409 `not_confirmable`。
- 成功 → `status=confirmed`、`confirmed_revision=plan_revision`。

### 取消

`POST /api/plans/{plan_id}/cancel` → `status=cancelled`；completed/cancelled → 409。

### 审计

`GET /api/plans/{plan_id}/audit?limit=50`  
返回 `entries`：`action_id / actor / action / target / before / after / timestamp`。敏感 key 已脱敏。

## 4. 运行记录

### POST /api/search-runs → 201

```json
{"plan_id": "pln_4ed1b39105954297"}
```

成功响应：

```json
{
  "run_id": "run_815daf7c163540f1",
  "plan_id": "pln_4ed1b39105954297",
  "plan_revision": 1,
  "confirmed_at": "2026-11-27T13:30:19+08:00",
  "status": "queued",
  "execution_mode": "disabled_in_phase1",
  "connector_calls": 0,
  "note": "Phase 1：连接器未启用，未发起任何外部请求；Phase 2 接入后由任务队列执行。",
  "created_at": "2026-11-27T13:30:19+08:00"
}
```

门禁：

- 未确认/确认失效 → 409 `plan_not_confirmed`；
- revision 不匹配 → 409 `confirmation_stale`；
- 已有 queued/running → 409 `run_already_exists`。

### GET /api/plans/{plan_id}/runs

返回 `runs` 数组（按创建时间倒序，默认 20 条）。

### GET /api/runs/{run_id}

返回单条 run；不存在 → 404。

## 5. 示例：未确认直接建任务

```powershell
curl.exe -s -X POST http://127.0.0.1:8788/api/search-runs ^
  -H "Content-Type: application/json" ^
  -d "{\"plan_id\":\"pln_xxx\"}"
```

```json
{"error":{"code":"plan_not_confirmed","message":"计划尚未确认。未确认的计划不得调用任何检索连接器。"}}
```

## 6. 版本与兼容

- `schema_version=1.0`；Phase 1 无破坏性变更。
- 新增字段遵循向后兼容：老客户端忽略未知字段。
- 删除/重命名字段必须升 `schema_version` 并在 `CHANGELOG.md` 记录。
