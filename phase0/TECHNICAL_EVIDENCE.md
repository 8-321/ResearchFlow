# ResearchFlow 技术证据与来源核对

**核对日期：** 2026-11-26 深夜至 2026-11-27 凌晨（Asia/Shanghai）  
**核对方式：** 官方文档/官方仓库 HTTP 抓取 + 本机只读探测。  
**快照目录：** `evidence/pages/`、`evidence/text/`；完整 URL、字节数、SHA-256、抓取时间见 `evidence/sources.json`。

> 状态说明：**已核实** = 官方文档或本机实测直接支持；**部分核实** = 只验证了页面/前端资源，未验证登录后流程；**待验证** = 需要样本或 Windows 实机测试；**不建议** = 与 PRD 原则冲突或证据不足。

---

## 1. 本机事实（不是网络传闻）

| 事实 | 证据 | 状态 |
|---|---|---|
| Windows 11 Build 26200，64 位 | `Get-CimInstance Win32_OperatingSystem` | 已核实 |
| 当前用户非管理员 | `WindowsPrincipal.IsInRole(Administrator)=False` | 已核实 |
| Zotero exe 10.0.8 | 文件 `D:\software\zotero\zotero.exe` 的 FileVersion/ProductVersion | 已核实 |
| Zotero 数据目录 E:\Zotero | `prefs.js` 的 `extensions.zotero.dataDir`、`useDataDir=true` | 已核实 |
| Local API 已启用 | `extensions.zotero.httpServer.localAPI.enabled=true`；`/api/` 返回 200 | 已核实 |
| Local API 只读可用 | `/api/users/0/items`、`/collections` 返回 200；无需认证 | 已核实 |
| Local API 写入未测 | 没有发送写请求；没有读取 `localAPIKeys.json` | 已核实（未执行） |
| Zotero 运行时直读 SQLite 被锁 | `sqlite3` `mode=ro` 返回 `database is locked` | 已核实 |
| PDF2zh 后端存在 | `D:\software\zotero-pdf2zh\server`；Python 3.12.14；pdf2zh-next 2.10.2；BabelDOC 0.7.1；PyMuPDF 1.28.2 | 已核实 |
| PDF2zh 服务未运行 | 8890、7860 当前无监听 | 已核实 |
| 12 个插件均 active | `extensions.json` + XPI manifest | 已核实 |
| Sci-Hub 插件 active | XPI `scihub@example.com.xpi` + extensions.json | 已核实 |
| 自定义 notesync 注入 | `autoconfig.js` + `zotero-notesync.cfg`；脚本调用 `ann.saveTx()` | 已核实 |
| 8765 句段服务运行 | 监听 127.0.0.1:8765；`server.py` 调 Google/MyMemory | 已核实 |

**关于 Zotero 计数：** Local API 在审计时报告 2,660 items、30 collections、317 journalArticle、96 thesis、162 attachments、1,899 annotations。计数会随用户操作变化；它不是“最终统计”。SQLite 快照的 191 attachments/1,593 annotations 等数字受 WAL 影响，只用于发现路径风险。

---

## 2. Zotero 官方 API 证据

### 2.1 Local API 的读取与写入边界

来源：Zotero Local API 官方文档（`zotero_local_api`）、Zotero 10 for Developers（`zotero_10_dev`）、Write Requests（`zotero_write_requests`）。

已核实：

1. 本地 API 根地址为 `http://localhost:23119/api/`。
2. 读取请求不需要认证。
3. Zotero 10+ 的写入需要**运行时本地 API key**；key 通过 `POST /api/local/authorize` 请求，用户确认后返回。
4. 写入请求必须带 `Zotero-Server-ID` 请求头；缺少时返回 428。
5. 写入 key 通过 `Zotero-API-Key` 或 `Authorization: Bearer` 传入；没有 key/错误 key 返回 401。
6. Local API 只服务本机登录用户；不要端口转发。
7. Zotero 10+ 的对象版本是本地版本，不等同于 Web API 版本；跨实例不能复用版本号。
8. Local API 没有网络速率限制，但这不意味着可以并发轰炸；它是单机服务。
9. Host 头必须是 `localhost`、`127.0.0.1` 或 `[::1]`；其他 Host 返回 400。

**对本项目的影响：**

- Phase 4 只读集成可以直接做。
- Phase 5 必须在 UI 里弹出“这次要写入什么”的授权；不能把 key 保存成普通配置。
- `zotero_links` 应同时存 `server_id`，否则换库/换实例会产生错误映射。
- 不能把 Local API 当作远程服务；前端和 FastAPI 都只绑 127.0.0.1。

### 2.2 写入不可“假装成功”

官方文档说明写入是 Zotero 10+ 新增能力，但仍要求运行时授权。由于本轮没有用户授权弹窗，**没有测试写入**。任何“写入 Zotero 已通过”的说法都不成立。

---

## 3. 学术来源 API 证据

### 3.1 OpenAlex：2026 年已不是旧的“免费无限”

来源：`openalex_auth`、`openalex_search`、`openalex_unpaywall`。

已核实（2026-11-27 抓取）：

- 无 key：10 requests/second。
- 免费 key：30 requests/second；免费账户约 **$1/日**预算。
- 付费/会员：50 requests/second（不同档位）。
- 无 key 仍可做基础查询；但 **cursor paging 超过第一页需要 key**。
- `search` 请求计价约 $1/1,000 次；普通 list+filter 约 $0.10/1,000 次。
- works 的 search 匹配 title/alternate_titles、abstract、fulltext、keywords；fulltext 只覆盖有全文的 works（官方称约 6,000 万）。
- `per_page` 最大 100；基础分页上限 10,000 条；更深分页用 cursor（需 key）。

**影响：** PRD 里“多源全面检索”不能按旧版 OpenAlex 免费额度估算。Phase 2 应先实现普通分页，设置预算/配额；不要把 cursor 深翻作为 MVP 必需项；以后需要时再向用户说明“要邮箱申请 key”。

### 3.2 Crossref：无注册，但有礼貌池和动态限额

来源：`crossref_api`、`crossref_docs`。

已核实：

- 公共 REST API 不要求 token；建议 HTTPS + `mailto` 进入 polite pool。
- 限额由响应头 `X-Rate-Limit-Limit` / `X-Rate-Limit-Interval` 动态公布；不能把某个固定数字写死。
- 官方 README 已标 **deprecated**，但 API 根仍然在线；实现时以 Swagger/实际响应为准。
- Crossref 适合 DOI 校验、出版元数据补全，不适合当唯一主题发现源。

### 3.3 Unpaywall：只做 DOI 查询，不做主题搜索

来源：`openalex_unpaywall`、`unpaywall_api`、`unpaywall_app_js`。

已核实：

- Unpaywall 的 REST API 是 `api.unpaywall.org/v2/{DOI}`，请求必须带真实 email。
- 官方产品页写“请限制在 100,000 calls/day”。
- 官方 OpenAlex 的 Unpaywall 页面明确：Unpaywall 负责“DOI 进、OA 答案出”；**找论文、列期刊文章、查仓库要用 OpenAlex**。
- 当前页面没有提供主题 search 端点；前端资源也没有可用的 search 产品入口。
- 本轮没有用真实 email 调用 Unpaywall（不能编造用户邮箱）。

**决策：** 不实现 Unpaywall search；只做 DOI OA 校验。主题检索由 OpenAlex 负责。PRD 的“Unpaywall search 已退役”按“不要按旧方案实现”处理。

### 3.4 CORE：公共 API 能查，但全文不一定是公共权限

来源：`core_api`；本机单次 `GET https://api.core.ac.uk/v3/search/works?q=triboelectric&limit=1`。

已核实：

- 页面写：CORE API 免费、可不注册，受 rate limits 约束；注册用户有更快额度。
- 页面写：1 个批量请求或 5 个单请求 / 10 秒。
- 本机实测：不带 key 的搜索返回 200 JSON；结果字段 `fullText` 为 `"Not available for public API users."`。
- 因此：CORE 可以作为“OA 元数据/仓库线索”源；不能假设公共 API 能直接拿全文。

### 3.5 Semantic Scholar：共享额度不是你的额度

来源：`semanticscholar_product`、`semanticscholar_swagger`、`semanticscholar_faq`。

已核实：

- 未认证请求：官方写 1,000 requests/second，但这是**所有未认证用户共享**的额度，并可能在高负载时进一步限流。
- API key：入门 1 RPS；可申请更高额度。
- 429 表示请求过多，应退避；403 表示 key 错误。
- Graph API 有 paper/author/citation/search 等端点。

**决策：** 以 1 RPS 保守限速，不把“1000”当成本项目可用吞吐；所有 429 记录并退避。

---

## 4. 候选项目证据

### 4.1 GROBID

来源：`grobid_quickstart`、`grobid_install`、`grobid_license`、`grobid_service`、`grobid_coordinates`。

已核实：

- 最新稳定版 **0.9.1**（官方文档）。
- 许可证 **Apache-2.0**。
- Docker 是官方推荐的最简方式；`0.9.1-full` 需要更多资源/GPU，`0.9.1-crf` 是 CPU-only 轻量版。
- 源码构建要求 OpenJDK 21。
- REST API 可输出 TEI；坐标文档说明 figure/table/formula/head/p/ref 等可带页码和 bbox。
- 本机没有 Java、Docker；WSL 没有发行版；所以本地 GROBID 目前不可运行。

**结论：** 不能把 GROBID 写进 Phase 1 的关键路径。Phase 7 前需要一个 Windows 部署 spike；若无法稳定跑，改用“PyMuPDF 文本块 + 手工/规则定位”的降级方案，并明确标记降级。

### 4.2 PDFMathTranslate-next

来源：`pdfmt_readme`、`pdfmt_pypi`；本机 venv 实测。

已核实：

- PyPI 当前 `pdf2zh-next 2.10.2`，要求 Python `>=3.10,<3.14`。
- 许可证 **AGPL-3.0**。
- README 说明 Windows EXE 推荐；也支持 CLI、WebUI、Docker、Python API；底层是 BabelDOC。
- 本机已有 Python 3.12.14 venv，装有 pdf2zh-next 2.10.2、BabelDOC 0.7.1、PyMuPDF 1.28.2。
- 本机 8890/7860 当前未监听；CLI 位于 `.local\bin` 但不在 PATH。

**结论：** 已有“能跑的基础”，但 Phase 6 必须先做样本测试和翻译引擎选择；不能把“有 venv”写成“翻译已验证”。

### 4.3 PaperQA2

来源：`paperqa_readme`、`paperqa_pyproject`、`paperqa_pypi`。

已核实：

- 版本 `2026.8.12`；Apache-2.0；Python `>=3.11,<3.15`。
- 默认使用 OpenAI embeddings/models；支持 LiteLLM 其他 provider 和本地 embedding。
- 提供 CLI、库 API、全文索引、引用回答、重排/上下文摘要。
- 官方 README 自称面向科学文献的高精度 RAG；这属于上游自述，不等于在本项目数据上已验证。

**待验证：** 它能否稳定给出“页码 + 原文片段 + 语义支持”，而不是只给作者-年份-页码。Phase 8 必须用 5–10 篇样本做逐句核对。

### 4.4 ASReview

来源：`asreview_docs`、`asreview_readme`、`asreview_pypi`。

已核实：

- 版本 3.0.8；Apache-2.0；Python >=3.10。
- 主动学习筛选、模拟、CLI/API；数据默认本地；有导出/项目管理。
- 适合大规模系统综述筛选，不是通用问答。

**决策：** 可选，Phase 3 以后再评估；MVP 不先引入。

### 4.5 PyMuPDF

来源：`pymupdf_about`、`pymupdf_annotations`。

已核实：

- 官方明确：PyMuPDF/MuPDF 提供 **AGPL 或商业许可** 两种。
- 支持 PDF 注释、坐标、文本块、页面渲染等。
- 本机只在 PDF2zh venv 中有 1.28.2，不是主环境。

**决策：** 用于原型可以，但必须在 Phase 1 的技术决策里写明许可证；如果未来闭源分发，先买商业许可或换库。不能把 AGPL 当成“随便用”。

---

## 5. ChatCNS 证据

来源：`chatcns_home`、`chatcns_index_js`、`chatcns_drawing_js`。

已核实：

- 首页 `https://www.chatcns.com/` HTTP 200，是 Vite/SPA。
- 公共前端包含 `Drawing` 路由、`text2img`/`img2img`、提示词输入、历史作品、`/api/ai-drawing/*` 调用。
- 示例 prompt 明确出现“图像类型：概念图。图像风格：科研简洁风。图像语言：英文。”
- 这支持“它能生成科研风格图片”的部分结论。
- **没有证据**表明它提供结构化节点/边编辑、证据 ID 绑定、可审查的逻辑图。公开前端显示的是图像生成，不是结构化科研绘图。

**结论：** 只参考交互/提示词；ResearchFlow 的逻辑图必须自建结构化数据 → SVG。不能把 ChatCNS 写成“科研绘图引擎”。

---

## 6. 对 PRD 假设的修正

| PRD 假设 | 实测 | 修正 |
|---|---|---|
| 用户 Zotero 可能是 10.0.8，需要核实 | 是 10.0.8 | 保持 10.0.8 基线 |
| Unpaywall 仍可按旧方案做主题搜索 | 官方现在只强调 DOI 查询；主题搜索归 OpenAlex | 不实现 Unpaywall search |
| OpenAlex 免费/宽松 | 2026 有 key/预算/cursor 限制 | Phase 2 先做基础分页，预算和 key 单列 |
| 先安装 GROBID 再做解析 | 本机无 Java/Docker/WSL 发行版 | 不能直接安装；先做部署 spike 或降级 |
| PDF2zh 可能未装 | 实际已有完整后端，只是没启动 | Phase 6 复用现有环境，但先做样本验证 |
| ChatCNS 可参考绘图 | 公开证据是图像生成 | 只做交互参考，自建结构化图 |

---

## 7. 不能写成事实的内容

以下目前**不能**写成“已支持/已完成”：

- “ResearchFlow 已能写入 Zotero” —— 没有测试写入。
- “PDF 翻译已通过” —— 没有样本验收。
- “GROBID 已在 Windows 跑通” —— 没有 Java/Docker。
- “PaperQA2 能给出页码级证据” —— 没有样本测试。
- “ASReview 能提高筛选效率” —— 没有本机数据。
- “ChatCNS 能画科研逻辑图” —— 公开证据不支持。
- “Unpaywall 能做主题检索” —— 官方当前不提供该入口。
- “Sci-Hub 只是插件、不会影响合规” —— 它 active，且与 PRD 直接冲突。

---

## 8. 复核命令（只读）

```powershell
# Zotero 版本
(Get-Item 'D:\software\zotero\zotero.exe').VersionInfo | Select FileVersion,ProductVersion

# Local API 只读探测
curl.exe -sS -D - -o NUL http://localhost:23119/api/
curl.exe -sS -D - -o NUL 'http://localhost:23119/api/users/0/items?limit=1'
curl.exe -sS -D - -o NUL 'http://localhost:23119/api/users/0/collections?limit=1'

# 工具链
& 'C:\Users\34137\AppData\Local\hermes\bin\uv.exe' python list
& 'C:\Users\34137\tools\node-v24.19.0-win-x64\node.exe' --version

# PDF2zh 环境
& 'C:\Users\34137\AppData\Local\hermes\bin\uv.exe' pip list --python 'D:\software\zotero-pdf2zh\server\zotero-pdf2zh-next-venv\Scripts\python.exe'
```

**注意：** 不要运行 `curl` 的写请求；不要在 Zotero 运行时复制 `zotero.sqlite` 作为备份。

---

## 9. 来源索引

完整机器可读清单：`evidence/sources.json`（37 条，含 URL、HTTP 状态、字节数、SHA-256、抓取时间）。  
核心来源：

- Zotero Local API：https://www.zotero.org/support/dev/web_api/v3/local_api
- Zotero Write Requests：https://www.zotero.org/support/dev/web_api/v3/write_requests
- Zotero 10 for Developers：https://www.zotero.org/support/dev/zotero_10_for_developers
- OpenAlex Auth：https://docs.openalex.org/how-to-use-the-api/rate-limits-and-authentication
- OpenAlex Unpaywall：https://help.openalex.org/access/unpaywall/
- Crossref API：https://api.crossref.org/
- Unpaywall API：https://data.unpaywall.org/products/api
- CORE API：https://core.ac.uk/services/api
- Semantic Scholar：https://www.semanticscholar.org/product/api
- GROBID：https://grobid.readthedocs.io/en/latest/
- PDFMathTranslate-next：https://github.com/PDFMathTranslate/PDFMathTranslate-next
- PaperQA2：https://github.com/Future-House/paper-qa
- ASReview：https://asreview.readthedocs.io/en/stable/
- PyMuPDF：https://pymupdf.readthedocs.io/en/latest/about.html
- ChatCNS：https://www.chatcns.com/

---

## 10. 最终判断

**证据支持的不是“系统已经能全自动做科研”，而是：**

1. Zotero 10.0.8 + Local API 的读取路径已具备；
2. 本地 Node/Python 足以启动 Phase 1 骨架；
3. PDF2zh 有可复用但未验证的后端；
4. GROBID/PaperQA2/ASReview 仍是候选，不是已交付能力；
5. 当前环境有必须先治理的合规/隐私/写入风险；
6. 下一步应当写“检索计划预览 + 状态机 + 未确认不得检索”的最小原型，而不是先接真实数据库。
