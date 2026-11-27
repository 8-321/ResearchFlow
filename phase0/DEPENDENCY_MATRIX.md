# ResearchFlow 依赖与组件矩阵

**依据：** PRD 2.1 Phase 0；审计日期 2026-11-26/27。  
**原则：** 只把官方文档、官方仓库和本机实测作为依据；版本、许可证、安装状态三者分开记录。

---

## 1. 结论摘要

| 结论 | 说明 |
|---|---|
| 可以立即进入 Phase 1 | Node 24.19、pnpm 12.5.1、uv 0.12.17、Python 3.12.14 均可用 |
| 后端固定 Python 3.12 | PDFMathTranslate-next 要求 `<3.14`；PaperQA2 支持 3.11–3.14；ASReview 支持 3.10+ |
| Zotero 只走 Local API | 直读 SQLite 在 Zotero 运行时被锁；官方也建议 Local API |
| GROBID 暂不进入 Phase 1 | Java、Docker 均未安装；WSL 无发行版；需另行批准或做 Windows 部署 spike |
| PDF 翻译已有基础但不能直接用 | PDF2zh 后端存在，但服务未启动；在线引擎/密钥/数据边界未确认 |
| 不能把 ChatCNS 当科研逻辑图引擎 | 公开前端表明 Drawing 是 text2img/img2img；只能参考其“提示词→图片”交互，不能推断结构化节点图 |
| 不要假设 AGPL 可闭源分发 | PDFMathTranslate-next、PyMuPDF 和大多数 Zotero 插件是 AGPL-3.0；商业分发前必须做许可证决策 |

---

## 2. 核心运行依赖

| 组件 | 采用/候选 | 版本基线 | 许可证 | 本机状态 | 结论 |
|---|---|---|---|---|---|
| 前端 | React + TypeScript + Vite | 待 Phase 1 固定 | MIT 等（按实际依赖） | Node 24.19 / pnpm 12.5.1 可用 | 采用 |
| 本地服务 | Python + FastAPI | Python 3.12.14 | MIT/BSD（按实际依赖） | uv 已装，项目环境未建 | 采用，先建隔离 venv |
| 应用数据库 | SQLite | 随 Python 3.12 | Public domain | 可用 | 采用；单用户 MVP |
| Zotero 连接 | Zotero Local API | Zotero 10.0.8 / API v3 | Zotero 自身条款 | Local API 已启用，只读 200 | 采用；写操作后置 |
| 结构解析 | GROBID | 0.9.1 | Apache-2.0 | **未安装**；Java/Docker 缺 | Phase 7 前阻塞 |
| PDF 处理/坐标 | PyMuPDF | 1.28.2（pdf2zh venv） | **AGPL-3.0 或商业** | 已随 PDF2zh 环境安装 | 需许可证决策 |
| 双语 PDF | PDFMathTranslate-next | 2.10.2 | **AGPL-3.0** | CLI + 3.12 venv 已存在 | Phase 6 前做样本验收 |
| 文献问答 | PaperQA2 | 2026.8.12 | Apache-2.0 | 未安装 | Phase 8 候选；先做证据定位测试 |
| 系统综述筛选 | ASReview LAB | 3.0.8 | Apache-2.0 | 未安装 | 可选；Phase 3 以后 |
| Word | python-docx | 待固定 | MIT | 未安装 | Phase 10 |
| Excel | openpyxl | 待固定 | MIT | 未安装 | Phase 10 |
| OCR | Tesseract | 5.2.0 | Apache-2.0 | 已装，含 chi_sim/eng/osd | 采用，Phase 7 样本测试 |
| PDF 文本/渲染辅助 | Poppler | 22.04.0 | GPL 系列（按发行版） | 已装，不在 PATH | 仅作为辅助，需记录许可证 |
| 图示 | 自有结构化节点/边 → SVG | 无上游依赖 | 自有代码 | 未实现 | 采用，避免把图像生成当逻辑图 |

---

## 3. 学术来源连接器

| 来源 | 当前能力 | 认证/配额（官方） | 本机连通 | 在本项目中的角色 | 限制/决策 |
|---|---|---|---|---|---|
| OpenAlex | works/authors/sources/locations/search | 无 key 10 RPS；free key 30 RPS；无 key 首屏后可分页但 cursor 深翻需 key；free account 约 $1/日预算；search $1/1,000 次、list+filter $0.10/1,000 次 | 直连/代理均 200 | 主检索源、OA 位置、元数据 | 2026 计费/密钥变化；先接普通检索，不接 cursor 深翻；以后向用户要邮箱申请 key |
| Crossref | DOI/出版元数据、过滤器、分页 | 无注册；HTTPS + mailto 进 polite pool；限额以响应头 `X-Rate-Limit-*` 为准 | 直连/代理均 200 | DOI 校验、出版信息补全 | README 自称 deprecated，API 根仍在线；以 Swagger/响应头为准 |
| Unpaywall | **仅 DOI → OA 记录**（`/v2/{DOI}`）；无主题搜索 | 必须带真实 email；官方产品页写 100,000 次/日 | 未用真实 email 调用 | DOI OA 状态/位置校验 | **不实现 search**；主题发现用 OpenAlex；不伪造 email |
| CORE | 元数据 + OA 全文检索 | 免费无注册有限额；1 个批量或 5 个单请求/10 秒；注册更快 | 单次 200 JSON | 补充 OA 仓库/全文来源 | 实测公共 API 返回 `fullText: Not available for public API users`；全文权限需另核 |
| Semantic Scholar | Graph API：paper/author/citation/search | 未认证 1,000 RPS 共享；API key 入门 1 RPS；429 需退避 | 直连/代理均 200 | 引用网络、补充候选 | 不能把共享 1,000 RPS 当成本项目可用配额；按 1 RPS 保守限速 |

**连接器共同要求：**

- 保存每次请求的 provider、URL、参数、时间、HTTP 状态、原始响应、SHA-256。
- 分页/重试/退避都要有上限；429/5xx 不静默吞掉。
- 字段缺失就保留 `null`，不伪造 DOI、作者、年份、期刊、引用次数。
- 不能把“搜索结果数量”当作质量或权威性结论。

---

## 4. Zotero 集成依赖

| 能力 | 依赖 | 实测/文档 | Phase |
|---|---|---|---|
| 读取条目/集合 | Local API GET | 只读 200；无需认证 | Phase 4 |
| 读取附件文件 | Local API `/file` 或文件路径 | 本地可读；需处理外链/缺失路径 | Phase 4 |
| 写入条目/附件 | Local API 写 + `Zotero-Server-ID` + 运行时 key | 文档明确要求；本轮未测 | Phase 5 |
| 防重复 | 本地 `zotero_links` + Zotero key + 版本 | 需自建幂等键 | Phase 5 |
| 批注 | PyMuPDF 直接写 PDF 或 Zotero annotation | 需先决定写原件还是派生副本 | Phase 7 |
| 插件兼容 | 插件自身 manifest | 12 个均 active；Sci-Hub 违规 | 环境治理 |

**硬约束：** 不能直接改 `zotero.sqlite`；不能在 Zotero 运行时复制主数据库当备份（WAL 可能不一致）；不能把 Local API 端口暴露到局域网。

---

## 5. PDF / 翻译 / 解析依赖

### 5.1 已存在的 PDF2zh 栈

| 项 | 实测 |
|---|---|
| 目录 | `D:\software\zotero-pdf2zh\server` |
| Python | 3.12.14 |
| pdf2zh-next | 2.10.2 |
| BabelDOC | 0.7.1 |
| PyMuPDF | 1.28.2 |
| Gradio | 5.35.0 |
| Server 默认端口 | 8890 |
| 当前状态 | **未监听 8890；未监听 7860** |
| CLI | `C:\Users\34137\.local\bin\pdf2zh_next.exe` |
| 旧产物 | `D:\software\pdf2zh_out\*.zh.dual.pdf` |

**结论：** 不是“没装”，而是“已装但没启动”。Phase 6 应先启动服务、用 4 类样本做对照，再决定是否包装；不能直接把它当产品服务。

### 5.2 PDFMathTranslate-next

- 官方 README：Windows EXE 推荐；支持 CLI、WebUI、Docker、Python API；后端是 BabelDOC。
- PyPI：`pdf2zh-next 2.10.2`，`Requires-Python <3.14,>=3.10`。
- 许可证：AGPL-3.0。
- 本机：Python 3.14 不兼容；已有 3.12.14 venv，可复用。

### 5.3 GROBID

- 最新稳定版：0.9.1；Apache-2.0。
- 官方 Quick Start：Docker 是最简单方式；full 镜像需要更多资源/GPU，crf 镜像 CPU-only。
- 源码构建要求 OpenJDK 21。
- 坐标：可对 figure/table/formula/head/p/ref 等返回页码和 bbox。
- 本机：无 Java、无 Docker、WSL 无发行版；不能把云端 demo 用于私有 PDF。
- 决策：**Phase 1 不依赖 GROBID；Phase 7 前先做 Windows 部署 spike，结果未通过就不进入批注阶段。**

### 5.4 PyMuPDF

- 官方：AGPL-3.0 或商业许可。
- 已随 PDF2zh venv 安装 1.28.2，但不是项目主环境。
- 决策：若项目只在本机个人使用，仍需保留许可证说明；若未来闭源分发/商业部署，必须购买商业许可或替换为可接受的库。不能默认“AGPL 等于免费随便用”。

### 5.5 PaperQA2

- 2026.8.12；Apache-2.0；Python `>=3.11,<3.15`。
- 默认 OpenAI embeddings/models；可通过 LiteLLM 换模型，可配本地 embedding。
- 优点：科学文献 RAG、重排、上下文摘要、引用回答。
- 风险：默认云模型、引用页码/段落定位需实测；不能因为“有引用”就认定证据成立。
- 决策：Phase 8 候选，不作为 Phase 1 依赖；先做 5–10 篇样本的“每句有页码/原文”测试。

### 5.6 ASReview

- 3.0.8；Apache-2.0；Python >=3.10。
- 主动学习筛选、模拟、CLI/API；数据默认本地。
- 决策：只有大规模系统综述/筛选场景启用；MVP 不先接。

---

## 6. ChatCNS 的边界

- 首页 `https://www.chatcns.com/` HTTP 200，但是 SPA。
- 公开前端包存在 `Drawing` 路由和 `text2img`/`img2img` 控件，示例 prompt 含“科研简洁风”；调用 `/api/ai-drawing/*`。
- 这证明它至少提供“提示词生成科研风格图片”的能力；**没有证据**证明它提供可编辑的结构化节点/边、证据绑定或逻辑图导出。
- 决策：只参考其提示词/图像交互；ResearchFlow 的科研逻辑图必须自己用结构化 JSON → SVG/PNG，节点/边绑定 evidence ID。不要照搬 Midjourney 式图片生成。

---

## 7. Phase 1 最小依赖清单（待用户批准后安装）

> 本轮不安装。下面只是 Phase 1 的最小集合。

**前端**

- `react`, `react-dom`, `typescript`, `vite`
- 表单/校验：优先原生 + 轻量库；不引入大型 UI 框架直到需要
- 测试：`vitest` + `@testing-library/react`（如采用）

**后端**

- `fastapi`, `uvicorn[standard]`, `pydantic`, `pydantic-settings`
- `sqlalchemy` 或直接 `sqlite3` + 迁移脚本；MVP 推荐 SQLAlchemy + Alembic 或轻量 SQL migration
- `pytest`, `httpx`
- 不安装 GROBID、PaperQA2、ASReview、PyMuPDF；Phase 1 不碰它们

**环境**

- 用 `uv venv --python 3.12.14` 建独立环境
- 用 pnpm workspace 管理前端
- 所有服务绑定 `127.0.0.1`
- 配置文件只放非敏感项；密钥走 Windows 凭据管理器/DPAPI

---

## 8. 版本固定策略

1. 每个外部工具/库在 `docs/versions.lock.md` 记录：名称、版本、来源 URL、许可证、安装日期、SHA-256（可获取时）。
2. 不在代码里写“latest”；不使用浮动 tag。
3. Zotero 插件不由本项目自动更新；升级前必须在测试库回归。
4. Python 3.12.14 作为基线；如果某个依赖要求 3.11，单独建环境，不混用。
5. Node 24.19.0 作为基线；pnpm lockfile 入库。

---

## 9. 明确不采用 / 阻塞项

| 项 | 原因 | 处理 |
|---|---|---|
| Sci-Hub 插件/下载 | 违反 PRD 合法获取原则 | 停用/移除；不实现 |
| 直接 SQLite 读写 | Zotero 运行时锁 + WAL 一致性风险 | 只用 Local API |
| 云端 GROBID demo | 私有 PDF 不应上传 | 本地部署后才用 |
| ChatCNS 作为逻辑图引擎 | 公开证据只支持图像生成 | 自建 SVG |
| 把 OpenAI 当默认模型 | 中国大陆不可用/合规风险 | 改用国产模型或本地模型，显式记录 |
| 把 PyMuPDF/PDF2zh 直接闭源分发 | AGPL/商业许可未决策 | 先做许可证方案 |
| 让 8765 服务进入产品 | 向 Google/MyMemory 发送句段 | 隔离；需用户明确同意后才可测试 |
