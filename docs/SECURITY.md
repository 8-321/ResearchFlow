# 安全与数据边界（Phase 1）

## 1. 部署形态

| 项 | Phase 1 事实 |
|---|---|
| 监听地址 | `127.0.0.1:8788`（只回环） |
| 用户 | 本机单用户；无账号/密码/多租户 |
| 浏览器 | 本机浏览器访问 `http://127.0.0.1:8788/` |
| 数据库 | 本地 SQLite，`data/researchflow.sqlite` |
| 外部服务 | 全部关闭；无 HTTP 客户端 |
| Zotero | 只读探测插件文件名与 autoconfig 是否存在；不打开数据库、不调用 Local API |
| 8765 | 只探测端口是否监听；不发送内容、不调用翻译 |

## 2. 威胁模型

### 2.1 防护目标

- 不让未确认的计划触发任何外部检索。
- 不把用户输入中的密钥/token 写进审计日志。
- 不覆盖/移动用户原件。
- 不把论文内容或本地路径上传到第三方。
- 不让服务暴露到局域网/公网。

### 2.2 主要风险与处置

| 风险 | 处置 | 证据 |
|---|---|---|
| 其他本机进程访问 API | 只监听 127.0.0.1；无鉴权是已知限制 | `config.Settings.host`、start 脚本 |
| 局域网访问 | 不绑定 0.0.0.0；Windows 防火墙未额外开放 | `/health` 返回 `loopback_only=true` |
| CSRF/跨站调用 | CORS 只允许本地 5173/4173；无 Cookie 鉴权 | `main.py` CORS 配置 |
| XSS | React 默认转义；无 `dangerouslySetInnerHTML`；CSP 未配置（已知限制） | 代码审查 |
| 密钥泄漏到审计 | `util.redact` 递归清理敏感 key，并扫描 `token=...` 等常见内联形式 | `test_audit_log_records_actions_and_redacts_secrets`、`test_redact_masks_inline_secret_values` |
| 路径泄漏 | `/health` 不返回路径/DB 文件名；错误信息不含绝对路径 | `test_health_does_not_leak_paths_or_secrets` |
| 点击劫持 | `X-Frame-Options: DENY` | `test_security_headers` |
| MIME 嗅探 | `X-Content-Type-Options: nosniff` | 同上 |
| 缓存泄漏 | API 与 /health 返回 `Cache-Control: no-store` | 同上 |
| 半条任务/脏数据 | `BEGIN IMMEDIATE` + 异常 `ROLLBACK` | `test_run_creation_failure_rolls_back_and_retry_succeeds` |
| 原件被改写 | Phase 1 无写原件代码；测试验证字节哈希不变 | `test_original_files_are_byte_identical` |

## 3. 密钥与凭据

- Phase 1 不读取、不保存任何 API key、token、密码、Cookie。
- 审计日志写入前，key 名含以下片段的字段替换为 `[redacted]`；字符串中 `token=...`、`api_key: ...` 等内联形式也会被替换：
  `api_key / apikey / secret / token / password / authorization`。
- 不在聊天、日志、数据库、文档中写入密码；未来接入连接器时使用本机凭据库/环境变量，并在 `TECHNICAL_EVIDENCE.md` 记录来源与权限。
- 已知限制：`redact` 只覆盖常见 key 名与 `key=value` 形式，无法识别任意编码/变形密钥；仍不要把密钥粘贴到备注/研究问题。Phase 2 应增加更长密钥模式与审计哈希链。

## 4. 外部数据边界

| 外部资源 | 是否发送数据 | 说明 |
|---|---|---|
| OpenAlex / Crossref / S2 / CORE / Unpaywall | 否 | Phase 1 只生成字符串，不发送 |
| Zotero Local API | 否 | 无客户端代码 |
| Zotero SQLite | 否 | 不打开 |
| 8765 翻译服务 | 否 | 只 TCP 探测端口，不发送文本 |
| 云端/第三方 | 否 | 无上传客户端、无密钥 |
| Google/MyMemory | 否 | 8765 内部行为不触发 |

## 5. 文件与权限

- 数据目录：`D:\科研\ResearchFlow\data`（用户目录，继承 Windows ACL）。
- 原件目录：`data/originals` 启动时创建；Phase 1 不写入。
- 日志：`logs/uvicorn.out.log`、`logs/uvicorn.err.log`；只含访问日志与启动信息。
- 数据库：建议仅当前用户可读写；本机非管理员账号。
- 备份：停止服务后复制 SQLite；WAL 模式下运行中复制可能不一致。

## 6. 合规预检（只读）

`GET /api/preflight` 检查：

1. Zotero 插件目录是否存在 `scihub*.xpi` → 有则 P0 横幅提示，ResearchFlow 不调用；
2. `autoconfig.js` 是否存在 → 有则 P1 提示可能注入脚本，不修改；
3. `127.0.0.1:8765` 是否监听 → 监听则 P1 提示会调用 Google/MyMemory，不调用。

预检不读取条目、不读取数据库、不修改任何文件；响应明确 `mode=read_only`、`未修改 Zotero`。

## 7. 授权边界

- 确认检索计划只授权“执行当前 revision 的文献元数据检索”。
- 不授权：下载全文 PDF、上传 PDF、写 Zotero、覆盖/修改本地文件、翻译 PDF、调用 8765。
- 这些高影响操作在后续阶段必须单独预览 + 独立确认；Phase 1 连执行器都没有。

## 8. 依赖与供应链

- 后端：FastAPI 0.165.0、Starlette 1.10.0、Uvicorn 0.54.0、Pydantic 2.14.4、pytest 9.2.0、httpx 0.29.0；Python 3.12.14。
- 前端：React 19.3.1、Vite 7.3.8、TypeScript 5.9.x、Vitest 3.2.7；Node 24.19.0、pnpm 12.5.1。
- 安装走国内镜像（清华 PyPI / npmmirror）；Phase 0 记录了版本、许可证与来源。
- 未引入 Docker/Java/WSL；未安装 Zotero 插件；未修改 Zotero 配置。

## 9. 已知安全限制

1. **无鉴权**：本机任何进程都可调用 API；只适合单用户回环部署。
2. **无 CSP**：静态页面未设置 Content-Security-Policy；后续可加。
3. **redact 覆盖有限**：只识别常见 key 名与 `key=value` 形式，任意编码/变形密钥仍可能漏过。
4. **无速率限制**：本地单用户暂不需要；Phase 2 连接器需加。
5. **无审计防篡改**：SQLite 审计可被本机用户修改；后续可加哈希链。
6. **日志保留**：uvicorn 日志未轮转，长期运行需清理。
