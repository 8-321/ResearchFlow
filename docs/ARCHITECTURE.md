# ResearchFlow 架构（Phase 1）

## 1. 系统边界

```mermaid
flowchart LR
    U["浏览器<br/>127.0.0.1:8788"] -->|"静态资源 + JSON API"| F["FastAPI<br/>app/main.py"]
    F --> S["StaticFiles<br/>app/dist"]
    F --> A["API 路由<br/>health / preflight / templates / plans"]
    A --> R["确定性规则<br/>services/rules.py"]
    A --> Q["查询式预览<br/>services/query_compiler.py"]
    A --> P["计划服务<br/>services/plan_service.py"]
    P --> M["状态机与门禁<br/>domain/plan_state.py"]
    P --> D[("SQLite<br/>data/researchflow.sqlite")]
    A --> C["只读合规预检<br/>services/compliance.py"]
    C -.->|"只读文件名/端口"| Z["Zotero 插件目录 / 8765"]
    A -.->|"Phase 1 禁用"| X["OpenAlex / Crossref / S2 / CORE / Unpaywall"]
```

**边界说明：**

- 浏览器只访问 `127.0.0.1:8788`；服务只监听回环地址。
- Phase 1 的外部连接器全部关闭，代码中没有 HTTP 客户端调用。
- Zotero 只做文件名与端口探测，不打开数据库、不读取条目、不写数据。
- 所有计划、术语、过滤器、假设、审计和运行记录在本机 SQLite。

## 2. 模块职责

| 模块 | 职责 | 不做什么 |
|---|---|---|
| `app/main.py` | 创建 FastAPI、CORS、安全响应头、异常映射、静态托管 | 不解析需求、不检索 |
| `app/api/health.py` | `/health`：版本、Phase、DB 健康、监听范围、连接器状态 | 不返回绝对路径/密钥 |
| `app/api/preflight.py` | 只读合规预检 | 不修改 Zotero、不读条目 |
| `app/api/templates.py` | 5 个提示词模板 | 模板只填充文本，不执行检索 |
| `app/api/plans.py` | 计划 CRUD、解析、确认、取消、run、审计路由 | 不包含业务规则 |
| `app/services/rules.py` | 中英概念词典、时间/语言/类型/排除/维度解析 | 不联网、不调用模型、不伪造字段 |
| `app/services/query_compiler.py` | 按来源生成检索式预览、字段语法说明、局限 | 不发送请求，不生成未核验的 filter |
| `app/services/plan_service.py` | 计划持久化、默认假设、过滤器、审计、事务、run 创建 | 不执行连接器 |
| `app/domain/plan_state.py` | 状态流转、限制性修改判定、确认门禁 | 不访问数据库 |
| `app/services/compliance.py` | Sci-Hub 插件、autoconfig 注入、8765 端口只读探测 | 不调用 Sci-Hub、不调用 8765 |
| `app/db/sqlite.py` | 每请求连接、WAL、外键、迁移执行 | 不做 ORM/自动迁移 |
| `app/src/pages/NewPlan.tsx` | 自然语言 + 结构化表单 + 实时摘要 | 不在前端伪造解析结果 |
| `app/src/pages/PlanPreview.tsx` | 计划预览、编辑、确认、运行记录 | 不直接调用连接器 |

## 3. 主流程

```mermaid
sequenceDiagram
    participant U as 用户
    participant UI as React
    participant API as FastAPI
    participant DB as SQLite

    U->>UI: 输入自然语言/结构化条件
    UI->>API: POST /api/plans
    API->>DB: 保存原文 + 结构化快照（draft）
    UI->>API: POST /api/plans/{id}/parse
    API->>API: rules.parse_request（无网络）
    API->>DB: 写术语/过滤器/假设/来源，revision+1
    API-->>UI: preview_ready 计划
    U->>UI: 审阅、改术语/过滤器/来源
    UI->>API: PATCH ...
    API->>DB: 限制性修改 → preview_ready，清空确认
    U->>UI: 勾选确认
    UI->>API: POST /api/plans/{id}/confirm
    API->>DB: confirmed + confirmed_revision
    U->>UI: 确认并开始检索
    UI->>API: POST /api/search-runs
    API->>API: assert_can_run（状态/确认/revision）
    API->>DB: queued run + blocked_in_phase1 job
    API-->>UI: run(status=queued, connector_calls=0)
```

## 4. 计划状态机

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> preview_ready: 解析成功
    preview_ready --> preview_ready: 限制性修改（revision+1）
    preview_ready --> confirmed: 明确勾选确认
    confirmed --> preview_ready: 限制性修改（确认失效）
    confirmed --> cancelled: 取消
    preview_ready --> cancelled: 取消
    confirmed --> confirmed: 仅改 notes
```

- `draft`：刚创建，尚未解析。
- `preview_ready`：已生成预览，可编辑、可确认。
- `confirmed`：当前 revision 已获授权，可创建 run。
- `cancelled`：用户取消；可保留草稿查看，但不能再建 run。
- `running/completed/failed` 为 Phase 2 执行器状态；Phase 1 的 run 只到 `queued`。

**硬门禁：** `assert_can_run(status, confirmed_at, confirmed_revision, revision)` 要求 `status=confirmed`、`confirmed_at` 非空、`confirmed_revision == revision`，否则 409。

## 5. 数据流与来源标注

每个条件都带 `origin`：

- `user_specified`：用户明确填写。
- `user_implied`：从自然语言推断。
- `user_translation`：用户术语的标准译名。
- `system_suggestion`：系统建议，默认关闭，不进入检索。

同一原则用于过滤器：`restrictive` 表示是否会减少候选文献；`enabled` 表示是否进入检索；`confirmed_by_user` 表示是否由用户明确启用。未填写字段写成“不限”，不写成空数组或隐性排除。

## 6. 本地/外部边界

| 资源 | Phase 1 行为 | 证据 |
|---|---|---|
| OpenAlex/Crossref/S2/CORE/Unpaywall | 只生成检索式字符串，`not_executed=true` | `query_compiler.py` 无 HTTP 客户端 |
| Zotero Local API | 不调用 | 无相关客户端代码 |
| Zotero SQLite | 不打开 | `compliance.py` 只 glob 插件目录 |
| 8765 翻译服务 | 只探测端口是否监听 | `socket.create_connection` 仅用于探测 |
| 用户原件 | 不写入、不移动 | `test_original_files_are_byte_identical` |
| 云端 | 不上传任何内容 | 无上传客户端、无密钥 |

## 7. 失败处理

- 所有写操作使用 `BEGIN IMMEDIATE`；异常时 `ROLLBACK`，避免半条 run/job。
- 领域错误统一映射为 `{"error":{"code","message"}}`，HTTP 状态由 `DomainError.http_status` 决定。
- 审计日志只记录动作前后的快照；`util.redact` 在所有写入前递归脱敏 key 名含敏感词的字段。
- 前端对 409/422 显示具体原因；确认弹窗未勾选时按钮禁用。
