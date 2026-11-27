# ResearchFlow Phase 0 环境审计

**审计日期：** 2026-11-26 深夜至 2026-11-27 凌晨（Asia/Shanghai）  
**执行范围：** 仅 PRD 2.1 的 Phase 0：只读环境审计。  
**没有执行：** 安装/卸载/更新任何插件；修改 Zotero 数据；写入 Zotero；登录学校图书馆；批量下载论文；修改或覆盖 PDF；读取密码、Cookie、API key 值。  

> 结论先说：这台机器已经具备 Node + Python + Zotero 10.0.8 + Local API + PDF2zh 后端的基础条件；但当前 Zotero 环境同时存在 **Sci-Hub 插件、直接改 Zotero 程序目录的自定义 notesync 脚本、会向 Google/MyMemory 发送句段的本地翻译服务**。这三项必须在进入真实文献流程前单独处理。Phase 0 没有动它们。

---

## 0. 结论摘要

| # | 实测结论 | 状态 |
|---|---|---|
| 1 | Windows 11 家庭版，64 位，Build 26200；当前用户是普通用户，非管理员 | 已核实 |
| 2 | Zotero 实际版本 **10.0.8**，安装在 `D:\software\zotero`，数据目录 `E:\Zotero` | 已核实 |
| 3 | Zotero Local API 已启用，`http://localhost:23119/api/` 返回 200；只读探测成功 | 已核实 |
| 4 | 审计时 Local API 报告约 **2,660 条条目、30 个分类、317 篇 journalArticle、96 篇 thesis、162 个附件、1,899 条批注** | 已核实（计数会随使用变化） |
| 5 | 12 个 Zotero 插件全部处于启用状态；其中 **Sci-Hub 插件处于启用状态** | 已核实 |
| 6 | Zotero 程序目录被 `autoconfig.js` 注入 `zotero-notesync.cfg`，该脚本会写批注/笔记 | 已核实 |
| 7 | 本机 `8765` 端口有自启动的句段翻译服务；代码调用 Google Translate 与 MyMemory | 已核实 |
| 8 | PDF2zh 后端已安装：Python 3.12.14 + pdf2zh-next 2.10.2 + BabelDOC 0.7.1 + PyMuPDF 1.28.2；当前 8890/7860 均未监听 | 已核实 |
| 9 | Node 24.19.0、npm 11.17.0、pnpm 12.5.1、uv 0.12.17 可用；uv 已有 Python 3.11.16/3.12.14/3.14.9 | 已核实 |
| 10 | Java、Docker 未安装；WSL 无 Linux 发行版；Docker/GROBID 方案需要用户批准安装 | 已核实 |

---

## 1. 主机与磁盘

| 项目 | 实测值 |
|---|---|
| 操作系统 | Microsoft Windows 11 家庭版 中文版 |
| 版本 / Build | 10.0.26200 / 26200 |
| 架构 | 64 位 |
| CPU | Intel Core 7 240H；10 核 / 16 逻辑处理器 |
| PowerShell | 7.6.6 |
| 当前用户 | `KE\34137` |
| 管理员 | **否** |
| 系统启动时间 | 2026-11-20 13:21:05 |

| 盘符 | 卷标 | 总容量 | 可用 |
|---|---|---:|---:|
| C: | OS | 543.2 GB | 277.5 GB |
| D: | 新加卷 | 250.0 GB | 51.4 GB |
| E: | 新加卷 | 130.0 GB | 50.0 GB |

**判断：** 当前磁盘足够做 Phase 1 原型；D 盘只剩约 51 GB，后续论文 PDF、双语 PDF、TEI 和导出物不要无限堆积，必须建立配额与清理策略。项目输出放在 `D:\科研\ResearchFlow`，没有写入 `E:\Zotero`。

---

## 2. 工具链

| 工具 | 实测 | 结论 |
|---|---|---|
| Node.js | 24.19.0 | 可做 React/TypeScript 前端 |
| npm | 11.17.0 | 可用 |
| pnpm | 12.5.1 | 可用 |
| uv | 0.12.17 | 可管理 Python 环境 |
| 默认 `python` | `C:\Users\34137\AppData\Local\Microsoft\WindowsApps\python.exe` | 微软商店别名，不可作为项目解释器 |
| uv Python | 3.11.16、3.12.14、3.14.9 已安装 | 3.12.14 是当前最稳妥的项目版本 |
| Git | `C:\Users\34137\AppData\Local\hermes\git\cmd\git.exe` | 可用 |
| Java | 未找到 | GROBID 源码/本地运行缺条件 |
| Docker | 未找到 | GROBID 官方推荐路径缺条件 |
| WSL | `wsl.exe` 存在，但无 Linux 发行版（`wsl --status` 退出码 50） | 不能直接跑 Docker/WSL 方案 |
| 7-Zip | `C:\Users\34137\scoop\shims\7z.exe` | 可用 |

**重要：** 不要在项目里直接调用 PATH 上的 `python`。Phase 1 应使用 `uv` 建独立环境，优先固定到 Python 3.12.14，并在配置中记录解释器绝对路径。

---

## 3. Zotero 实测

### 3.1 本体与目录

| 项目 | 实测值 |
|---|---|
| 安装目录 | `D:\software\zotero` |
| 主程序 | `D:\software\zotero\zotero.exe` |
| FileVersion | **10.0.8** |
| ProductVersion | **10.0.8** |
| Profile | `C:\Users\34137\AppData\Roaming\Zotero\Zotero\Profiles\mp75k5z1.default` |
| 数据目录 | `E:\Zotero` |
| `useDataDir` | `true` |
| Local API | `extensions.zotero.httpServer.localAPI.enabled = true` |
| 监听 | `127.0.0.1:23119` |
| 注册表残留 | 同时能看到 10.0.6 和 10.0.8 两个卸载项；以 exe 文件版本为准 |

### 3.2 Local API 只读探测

实测：

- `GET http://localhost:23119/api/` → **HTTP 200**
- 响应头：`X-Zotero-Version: 10.0.8`、`Zotero-API-Version: 3`、`Zotero-Schema-Version: 44`
- `GET /api/users/0/items?limit=1` → 200，`Total-Results: 2660`
- `GET /api/users/0/collections?limit=1` → 200，`Total-Results: 30`
- 只读请求无需认证；本轮没有发任何写请求

官方文档确认：

- Local API 地址是 `http://localhost:23119/api/`
- 读取不需要认证；**Zotero 10+ 的写入需要本地运行时授权 key**
- 写入必须带 `Zotero-Server-ID` 请求头；缺少返回 428
- 本地 API 不暴露外网，不能端口转发
- 本地 API 没有网络速率限制；读取很快，但不应把它当作并发数据库

**结论：** Phase 2/4 应通过 Local API 读取；不要直接读 SQLite。实测 `mode=ro` 直读 `zotero.sqlite` 时遇到 `database is locked`，因为 Zotero 正在运行且数据库是 WAL。官方文档也明确建议用 Local API。

### 3.3 数据库与附件组织

Local API 计数（本次审计时）：

| 类型 | 数量 |
|---|---:|
| items 总计 | 2,660 |
| collections | 30 |
| journalArticle | 317 |
| thesis | 96 |
| attachment | 162 |
| annotation | 1,899 |

文件系统实测：

| 项目 | 数值 |
|---|---:|
| `E:\Zotero\storage` PDF 数 | 81 |
| PDF 总大小 | 0.96 GB |
| storage 全部文件 | 362 |
| storage 全部大小 | 0.99 GB |
| storage 顶层目录 | 136 |

SQLite 只读快照（受 WAL 影响，仅做风险线索，不作为权威计数）：

- 附件记录 191 条
- 其中 `storage:` 83 条、`att://` 25 条、绝对路径 53 条、无路径 30 条
- 在快照上逐个检查：`storage:` 83/83 存在；`att://` 25/25 存在；绝对路径仅 15/53 存在，**38 条绝对路径未找到文件**
- 该检查没有修改路径；Phase 3/5 必须重新用 Local API 核验，不能直接批量“修复”

**判断：** 当前库不是“全部由 Zotero 托管”的单一存储模式，存在大量外链文件。做任何附件重命名、移动或批量整理前，必须先做路径映射和备份。`Zotero Attanger` 这类插件不要直接对 2,600+ 条现有库批量运行。

### 3.4 插件清单

12 个 XPI 均在 `extensions.json` 中显示 `active=true`。完整字段见 `PLUGIN_COMPATIBILITY.csv`，摘录如下：

| 插件 | 版本 | 声明上限 | 许可证 | 风险摘要 |
|---|---:|---|---|---|
| Del Item With Attachment | 0.5.1 | 11.0.* | AGPL-3.0 | 未发现公开冲突声明 |
| Green Frog | 0.22.3 | **10.0.*** | AGPL-3.0 | 上限很窄，Zotero 升级后可能失效 |
| Jasminum | 1.1.48 | 11.*.* | AGPL-3.0 | 兼容 |
| Zotero PDF2zh | 4.1.8 | 11.* | AGPL-3.0 | 依赖本地 server；当前未启动 |
| Sci-Hub Plugin | 2.0.1 | **10.0.*** | AGPL-3.0 | **违反 PRD，必须停用** |
| Zotero OCR | 0.9.7 | 10.* | AGPL-3.0 | 依赖 Tesseract/Poppler，未做样本回归 |
| Zotero Attanger | 1.5.7 | 11.* | AGPL-3.0 | 批量整理会放大现有外链风险 |
| Translate for Zotero | 2.4.8 | 10.9.9 | AGPL-3.0 | 已接本机 8765；会把句段发往第三方 |
| ZoteroQuicklook | 1.0 | 10.* | MIT | 上游仓库已重定向；Windows 预览链路未测 |
| Ethereal Style | 6.1.3 | 11.* | AGPL-3.0 | 体积 3.17 MB；发布 tag 非语义化 |
| Actions and Tags | 2.6.3 | 10.999.999 | AGPL-3.0 | 动作可能改变条目，需纳入写入审计 |
| Zutilo | 4.2.2 | 10.* | MPL-2.0 | 最近提交较早，维护风险 |

**没有发现公开声明的“确定冲突”不等于“已验证无冲突”。** Phase 0 没有逐个触发插件功能；插件运行时的行为必须在测试库/测试条目中回归。

### 3.5 已存在的非插件改动（高风险）

#### A. 启动时注入 `zotero-notesync.cfg`

- `D:\software\zotero\defaults\pref\autoconfig.js`（144 B，SHA-256 `9580C6...DBC`）设置：
  - `general.config.filename = zotero-notesync.cfg`
  - `general.config.obscure_value = 0`
  - `general.config.sandbox_enabled = false`
- `D:\software\zotero\zotero-notesync.cfg`（18,590 B，SHA-256 `D612CA...42F`）在 Zotero 启动时注册 notifier、注入阅读器选择弹窗，并调用 `ann.saveTx()`、`addSelectionNote()` 等写入批注/笔记。
- 该脚本**不在插件目录、不在插件清单里**，没有看到来源仓库、版本号或许可证。
- 它修改的是 Zotero 程序目录，不是用户数据目录；Zotero 升级/重装可能覆盖或失效。

**风险：** 这是当前最需要先冻结的“影子写入通道”。Phase 0 未修改、未删除。Phase 1 前应备份两个文件并决定：保留但隔离、或移除 autoconfig 注入。严禁在未确认前让 ResearchFlow 与它同时写同一批条目。

#### B. 开机自启的 8765 句段翻译服务

- 启动快捷方式：`C:\Users\34137\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup\Zotero逐句对照翻译.lnk`
- 目标：`C:\Users\34137\AppData\Roaming\uv\python\cpython-3.12.14-windows-x86_64-none\pythonw.exe D:\software\zotero-sentence-pair\server.py`
- 审计时监听：`127.0.0.1:8765`
- `server.py` 的代码可见它会调用：
  - `https://translate.googleapis.com/translate_a/single`
  - `https://api.mymemory.translated.net/get`
- `Translate for Zotero` 的 `customGPT1.endPoint` 指向 `http://127.0.0.1:8765/v1/chat/completions`
- 该服务把论文句段发往 Google/MyMemory；这不是本地模型，也不是“完全离线”。

**风险：** 即使只发句段，也属于向第三方服务发送论文内容。Phase 0 没有关闭它；在用户明确同意其数据边界前，不得让 ResearchFlow 复用它。

#### C. 明文凭据

- `Translate for Zotero` 的 `prefs.js` 中存在 `ZoteroPDFTranslate.secretObj`，其中包含非空的第三方翻译服务凭据字段。本次没有记录/输出具体值。
- PDF2zh 的 `config.toml` 也存在多个 `*_api_key` 字段；本次只确认字段存在，没有读取值。
- 结论：当前配置不适合直接进入产品化；Phase 1 必须改为 Windows 凭据管理器/DPAPI 或环境注入，并轮换已经暴露过的凭据。

---

## 4. PDF、OCR、翻译

| 能力 | 实测 | 结论 |
|---|---|---|
| PDF 阅读 | Zotero 内置阅读器；Edge 158；Chrome 158；WPS 12.1 | 可用；没有注册 Adobe Acrobat 独立阅读器 |
| 中文字体 | Microsoft YaHei、SimSun、SimHei、KaiTi、DengXian、Noto Sans SC、Noto Serif SC | 满足中文批注/双语 PDF 的基本字体条件 |
| Tesseract | 5.2.0，`chi_sim + eng + osd` | 已装，不在 PATH，Zotero OCR 已配置绝对路径 |
| Poppler | 22.04.0，`pdftotext/pdftoppm/pdfinfo` | 已装，不在 PATH |
| PDFMathTranslate-next CLI | `C:\Users\34137\.local\bin\pdf2zh_next.exe` | 已装；不在 PATH |
| PDF2zh Zotero server | `D:\software\zotero-pdf2zh\server` | 已装 Python 3.12.14 环境；8890 当前未监听 |
| PDF2zh 依赖 | pdf2zh-next 2.10.2、BabelDOC 0.7.1、PyMuPDF 1.28.2、Gradio 5.35.0 | 与插件 README 基线一致 |
| PDF2zh GUI | 7860 当前未监听 | 需要手动启动 |
| 已有翻译产物 | `D:\software\pdf2zh_out` 有 `.zh.dual.pdf` / `.zh.mono.pdf` | 曾实际运行过；不代表当前可重复 |
| OCRmyPDF / mutool | 未找到 | 不采用 |

PDF2zh 的 `使用说明.txt` 写的是“排版模型本地、翻译文字走在线引擎（Bing）”；`config.toml` 里还有 OpenAI、DeepSeek、AliyunDashScope、SiliconFlow 等多个引擎配置。**任何翻译运行前必须显示实际引擎和数据去向，并取得用户确认。**

---

## 5. 网络与外部来源

| 项目 | 实测 |
|---|---|
| Clash 代理 | `127.0.0.1:7897`，进程 `verge-mihomo` |
| `HTTP_PROXY` / `HTTPS_PROXY` 环境变量 | 空 |
| 直接访问 OpenAlex | HTTP 200 |
| 直接访问 Crossref | HTTP 200 |
| 直接访问 Semantic Scholar | HTTP 200 |
| 直接访问 CORE | HTTP 301；跟随重定向后返回 200 JSON |
| 官方文档抓取 | 通过显式代理 `http://127.0.0.1:7897` 成功 |

**判断：** 这些学术 API 在本机当前网络下可直接访问，代理不是硬依赖；但 Zotero/出版社/学校图书馆的登录链路没有测试。Phase 2 连接器应支持“直连 + 可选代理”，不能在代码里硬编码代理。

---

## 6. 现有研究文件组织

- Zotero 正式库在 `E:\Zotero`，`storage` 采用 Zotero 的 8 字符 key 子目录。
- 读取到的附件路径混合了：Zotero 托管文件、`att://` 形式外链、绝对路径外链、无路径记录。
- 现有 81 个 PDF、约 0.96 GB；大量条目是批注/笔记/学位论文记录。
- 数据目录内有 `zotero.sqlite.bak`、`zotero.sqlite.1.bak`、`zotero.sqlite.zn-*.bak` 等本地备份，但都在同一个数据目录，不能替代异地备份。
- 本次没有打开/打印标题、摘要、笔记正文，也没有读取密码/Cookie/Key。

---

## 7. 未验证 / 未执行

以下项目明确是**未验证**，不得在后续文档里写成“已支持”：

- Zotero Local API 写入、授权弹窗、Server ID 校验；
- 任何插件的真实运行行为、批量处理、冲突；
- 38 条缺失绝对路径是否仍可通过其他位置找回；
- PDF2zh 对单栏/双栏/公式/扫描件的质量；
- Tesseract OCR 对本机样本的质量；
- GROBID 在 Windows 的部署和解析质量；
- PaperQA2 的页码级证据定位；
- ASReview 的筛选效果；
- 学校图书馆授权访问和任何付费全文；
- ChatCNS 登录后的 Drawing 完整流程。

---

## 8. 证据索引

- 机器可读事实：`evidence/audit_facts.json`
- 插件清单与 XPI 哈希：`evidence/plugin_manifests.json`
- 公开来源快照清单：`evidence/sources.json`
- 官方文档/仓库快照：`evidence/pages/`、`evidence/text/`
- 插件兼容矩阵：`PLUGIN_COMPATIBILITY.csv`

---

## 9. Phase 1 入口条件

Phase 1 可以做“项目骨架 + 检索计划预览 + 状态机 + 未确认不得检索门禁”，但必须先满足：

1. 用户明确批准安装 Phase 1 依赖（Node 前端依赖、Python 3.12 venv、FastAPI 等）。本轮未安装。
2. 不启动任何真实 Zotero 写入；Local API 只读。
3. 先备份/隔离 `autoconfig.js` 与 `zotero-notesync.cfg` 的现状，不在 Phase 1 删除。
4. 不接入 8765 作为产品翻译服务；如要测试，只能对用户明确同意的最小样本、显示第三方去向。
5. 先定义“原始 PDF 哈希不变”的测试，再写任何翻译/批注代码。
6. 所有服务绑定 `127.0.0.1`，不监听局域网。

**Phase 0 结论：** 环境足够启动 Phase 1 的本地骨架；但真实文献写入、翻译、GROBID 和插件批注都还不能直接进入。下一步应先做可运行的检索计划原型，而不是接真实检索。
