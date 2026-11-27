# 技术证据（Phase 1）

> Phase 0 的完整外部证据在 `../phase0/TECHNICAL_EVIDENCE.md`，含官方文档/仓库快照、URL、字节数、SHA-256、抓取时间。本文件只记录 Phase 1 实际使用的依赖与代码来源。

## 1. 运行时与依赖（本机实测，2026-11-27）

| 组件 | 版本 | 许可证 | 来源/核验 |
|---|---|---|---|
| Python | 3.12.14 | PSF-2.0 | `backend/.venv` 实测 |
| FastAPI | 0.165.0 | MIT | PyPI/官方仓库；`pip show` |
| Starlette | 1.10.0 | BSD-3-Clause | FastAPI 依赖 |
| Uvicorn | 0.54.0 | BSD-3-Clause | PyPI |
| Pydantic | 2.14.4 | MIT | PyPI |
| pytest | 9.2.0 | MIT | dev 依赖 |
| httpx | 0.29.0 | BSD-3-Clause | dev 依赖/TestClient |
| Node.js | 24.19.0 | MIT | 本机安装 |
| pnpm | 12.5.1 | MIT | 本机安装 |
| React | 19.3.1 | MIT | `app/node_modules/react/package.json` |
| Vite | 7.3.8 | MIT | 构建输出 |
| TypeScript | 5.9.x | Apache-2.0 | dev 依赖 |
| Vitest | 3.2.7 | MIT | 测试输出 |
| Playwright Core | 1.65.x | Apache-2.0 | 截图脚本；使用本机 Edge，不下载浏览器 |

版本以本机安装为准；升级前需重跑 `scripts/test-all.ps1` 并更新本表。

## 2. 外部接口依据

Phase 1 **没有调用**以下接口，只参考 Phase 0 已核验的官方文档生成查询式字符串：

- OpenAlex Works/Search/Filter 文档（Phase 0 快照 `phase0/evidence/pages/openalex_*.html`）。
- Crossref REST API 文档（`phase0/evidence/pages/crossref_*.html`）。
- Semantic Scholar Graph API Swagger（`phase0/evidence/pages/semanticscholar_swagger.json`）。
- CORE API v3 文档（`phase0/evidence/pages/core_api.html`）。
- Unpaywall API 文档（`phase0/evidence/pages/unpaywall_*.html`）。

**未验证：** 真实请求、配额、字段返回、分页、速率、错误码；Phase 2 必须用固定 DOI/题名集逐项验证，不能把预览字符串当成已通过的查询。

## 3. 本机环境依据

见 `phase0/ENVIRONMENT_AUDIT.md`、`phase0/PLUGIN_COMPATIBILITY.csv`、`phase0/DEPENDENCY_MATRIX.md`、`phase0/RISK_REGISTER.md`。与本阶段直接相关：

- Zotero 10.0.8；Local API 200；数据目录 E:\Zotero。
- Sci-Hub 插件 active；autoconfig 注入存在；127.0.0.1:8765 监听。
- 无 Java / Docker / WSL；Node 24 + pnpm 12 + uv 0.12 + Python 3.12。
- 磁盘：C/D/E 可用空间充足；项目写 D。

## 4. 代码来源

- Phase 1 代码为本次会话原创，未复制第三方项目源码。
- 依赖通过官方包管理器安装：uv（清华 PyPI 镜像）、pnpm（npmmirror）。
- 未安装 Zotero 插件、未修改 Zotero 配置、未下载论文。

## 5. 测试证据

- 后端 30 passed（`backend/tests/`）。
- 前端 11 passed（`app/src/**/*.test.*`）。
- 构建：index 0.78 kB / CSS 26.71 kB / JS 269.17 kB（gzip 82.75 kB）。
- E2E：`evidence/phase1/screenshots/ui-run.json`，console_errors=[]，run=queued，connector_calls=0；桌面 1440/1440、移动 390/390 无横向溢出。
