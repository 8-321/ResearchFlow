# ResearchFlow Phase 0 风险登记

**审计日期：** 2026-11-26/27  
**状态：** Phase 0 只读审计结束；本轮没有处置/删除/修改任何用户数据或插件。  
**分级：** P0 = 进入下一阶段前必须处理；P1 = 进入相关功能前必须处理；P2 = 监控/排期。  
**概率：** 高 = 已有直接证据或会发生；中 = 条件满足时可能发生；低 = 需要特定条件。

---

## 1. 先处理清单（Top 6）

| 顺序 | 风险 | 为什么现在处理 |
|---:|---|---|
| 1 | Sci-Hub 插件仍启用 | 与 PRD 的“合法获取全文”原则直接冲突；即使不使用，也不应留在产品环境 |
| 2 | `zotero-notesync.cfg` 影子写入 | 它绕过插件系统写批注/笔记；与 ResearchFlow 的写入授权/审计模型冲突 |
| 3 | 8765 服务把句段发往 Google/MyMemory | 论文内容离开本机；产品化前必须隔离或替换 |
| 4 | 明文翻译凭据 | `prefs.js`/PDF2zh `config.toml` 中存在第三方服务凭据字段；不应进入代码库/日志 |
| 5 | 38 条绝对路径附件缺失 | 后续“读取全文/哈希/批注”会失败；批量修复前必须核验 |
| 6 | Zotero 写入未测试 | 不能在真实库上“试一下”；必须先在测试集合做授权/幂等/回滚 |

---

## 2. 风险登记表

| ID | 级别 | 概率 | 领域 | 发现/证据 | 影响 | 缓解措施 | 门槛/状态 |
|---|---|---|---|---|---|---|---|
| R-001 | P0 | 高 | 合规/版权 | `scihub@example.com.xpi` 2.0.1 在 `extensions.json` 中 `active=true`；插件描述为从 Sci-Hub 下载 | 违反 PRD 0.1；可能带来版权/机构合规风险；会污染“合法全文”证据链 | 由用户确认后停用/移除；ResearchFlow 永不调用；不实现 Sci-Hub 适配器 | 未处置；进入 Phase 3 前必须关闭 |
| R-002 | P0 | 高 | 数据完整性 | `D:\software\zotero\defaults\pref\autoconfig.js` 注入 `zotero-notesync.cfg`；脚本调用 `ann.saveTx()`、`addSelectionNote()` | 可能在用户不知情时改批注/笔记；与 ResearchFlow 的预览/授权/审计冲突；Zotero 升级后可能失效 | 备份两文件；冻结该通道；决定移除 autoconfig 或改造成受控插件；所有写入加审计 | 未处置；Phase 1 开始前冻结 |
| R-003 | P0 | 高 | 隐私/数据出境 | `server.py` 调用 `translate.googleapis.com`、`api.mymemory.translated.net`；`Translate for Zotero` 指向 `127.0.0.1:8765` | 论文句段离开本机；可能违反“未授权不上传全文/内容”的要求；服务可用性依赖第三方 | 产品不接 8765；测试必须显式提示并取得同意；优先本地模型/合规国内服务 | 未处置；Phase 6 前必须替换/隔离 |
| R-004 | P0 | 高 | 密钥安全 | `ZoteroPDFTranslate.secretObj` 存在非空第三方凭据字段；PDF2zh `config.toml` 有多处 `*_api_key`；本轮未读取值 | 凭据泄露、滥用、账单风险；日志/仓库可能二次泄露 | 轮换已暴露凭据；迁移到 Windows Credential Manager/DPAPI；日志脱敏；禁止写入 `.env`/Git | 未处置；Phase 1 配置层必须解决 |
| R-005 | P1 | 高 | 文件完整性 | SQLite 快照：53 条绝对路径附件中 38 条文件不存在；`storage:` 83/83、`att://` 25/25 存在 | 读取/哈希/翻译/批注会失败；用户以为“有全文”实际没有 | 用 Local API 重新枚举；逐条生成 missing report；不自动移动/改名；提供人工重新关联 | 未处置；Phase 3 前处理 |
| R-006 | P1 | 高 | Zotero 写入 | 本轮只读；官方文档要求运行时 key + `Zotero-Server-ID`；写入未测试 | 可能产生重复条目/附件，覆盖用户元数据，或误写真实库 | 先在测试集合；写入预览；幂等键；版本检查；写后核验；可回滚 | Phase 5 门禁 |
| R-007 | P1 | 中 | 数据快照 | Zotero 运行时 `sqlite3 mode=ro` 返回 `database is locked`；官方说明 WAL | 直接读/复制数据库可能得到旧快照或不一致备份 | 禁止直读；只用 Local API；备份用 Zotero 自身机制/停机复制 | 已识别；架构约束 |
| R-008 | P1 | 高 | PDF 翻译运行 | PDF2zh 后端已安装但 8890/7860 未监听；`config.toml` 配了多个在线引擎 | 误以为“翻译可用”；运行时可能把内容发往未确认的引擎 | 启动前显示引擎/数据去向；固定版本；4 类样本验收；默认禁用云端 | Phase 6 门禁 |
| R-009 | P1 | 中 | PDF 翻译质量 | 没有对本机样本做单栏/双栏/公式/表格/扫描件测试 | 公式错位、表格破版、译文漏句，导致误读 | 建 4 类样本集；记录引擎/参数；逐页对照；失败样本不进正式库 | Phase 6 门禁 |
| R-010 | P1 | 高 | 结构解析 | GROBID 0.9.1 未安装；Java/Docker 未装；WSL 无发行版；官方推荐 Docker | 无法建立页/章节/图表/bbox 映射；红黄蓝批注失去定位基础 | 先做 Windows 部署 spike（Docker Desktop 或 Java 21 本地）；不通过则改用降级方案并标注 | Phase 7 前 |
| R-011 | P1 | 高 | 模型/合规 | PaperQA2 默认 OpenAI embeddings/models；本机 OpenAI API 不可用 | 默认配置不可运行；若强行接云，涉及数据出境/可用性 | 改用国产 OpenAI-compatible/本地 embedding；记录 provider/model；小样本验证引用 | Phase 8 前 |
| R-012 | P1 | 高 | 许可证 | PyMuPDF 官方：AGPL-3.0 或商业许可 | 闭源分发/商业部署可能触发 AGPL 义务 | 先明确使用/分发模式；商业许可或替换；在 NOTICE/第三方清单记录 | Phase 1 技术决策 |
| R-013 | P1 | 高 | 许可证 | PDFMathTranslate-next 为 AGPL-3.0 | 包装/分发方式不当会触发源码开放义务 | 独立进程调用并评估；分发前法律/许可审查；保留源与修改说明 | Phase 6 前 |
| R-014 | P2 | 中 | API 成本/覆盖 | OpenAlex 2026：无 key 10 RPS、free key 30 RPS、约 $1/日、cursor 深翻需 key | 检索不完整或突然 429/预算耗尽；影响“全面”承诺 | 预算/配额显示；基础分页先行；key 申请单列；缓存原始响应 | Phase 2 |
| R-015 | P2 | 中 | API 能力 | Unpaywall 只支持 DOI 查询；官方把主题搜索归 OpenAlex | 按旧方案实现会得到 404/空结果 | 不实现 search；OpenAlex 做发现，Unpaywall 只做 DOI OA 校验 | Phase 2 |
| R-016 | P2 | 中 | 全文可得性 | CORE 公共 API 返回 `fullText: Not available for public API users` | 误判“有全文”；下载失败 | 只把 CORE 当线索/元数据；全文状态明确显示；不伪造 PDF | Phase 3 |
| R-017 | P2 | 中 | 插件升级 | Green Frog/Sci-Hub 声明上限 10.0.*；当前 10.0.8 刚好兼容 | Zotero 小版本升级可能让插件失效/被禁用 | 冻结 Zotero 自动更新；升级前测试库回归；记录 manifest 上限 | 环境治理 |
| R-018 | P2 | 中 | 插件交互 | 12 个插件全 active；未逐个触发；PDF2zh/Translate 功能重叠 | UI 冲突、重复翻译、性能下降、元数据被改 | 建最小插件基线；禁用非必要；测试库逐项回归 | Phase 1/4 |
| R-019 | P2 | 中 | 磁盘 | D 可用 51.4 GB、E 可用 50.0 GB；PDF/译文/TEI 会增长 | 磁盘耗尽导致任务失败/数据库损坏 | 配额、清理策略、输出目录监控、原始 PDF 不复制多份 | 持续 |
| R-020 | P2 | 中 | 备份 | Zotero 数据目录内有 `.bak`，但都在同盘同目录；未验证异地备份 | 磁盘/误操作会同时丢失主库与备份 | 建立停机快照/异地备份；不要只依赖 `.bak`；备份前确认 WAL | Phase 1 前建议 |
| R-021 | P2 | 中 | 安装权限 | 当前用户非管理员；Docker Desktop/WSL 安装通常需要管理员 | GROBID/容器方案无法按计划落地 | 把安装拆成用户批准的独立步骤；优先无管理员方案；失败则降级 | Phase 7 前 |
| R-022 | P2 | 低 | 范围蔓延 | ChatCNS 公开前端是 text2img/img2img；不是结构化逻辑图 | 误做成“AI 画图”，偏离证据绑定 | 只参考交互；自建 JSON→SVG；图中节点/边必须绑定 evidence ID | 设计阶段 |
| R-023 | P2 | 中 | 合法全文 | 学校图书馆登录/机构订阅未测试；PRD 禁止收集密码 | 无法获取付费全文；若处理不当会违规 | 用户手动登录；不接收密码；只保存合法 OA/机构允许的本地文件 | Phase 3 |
| R-024 | P2 | 低 | 本地端口暴露 | Local API 读取无需认证；当前只监听 127.0.0.1 | 若误绑 0.0.0.0/端口转发，局域网可读用户文库 | 服务只绑 loopback；防火墙；启动时检查监听地址；不提供远程访问 | 持续 |
| R-025 | P1 | 高 | 证据幻觉 | AI/RAG 可能给出“有引用但不支持结论”的文本 | 违反 PRD 的逐条留证/不编造原则 | 强制 evidence 表；每句必须绑定 quote/page/bbox；无证据拒答；人工审核状态 | 全阶段 |

---

## 3. Phase 1 门禁

Phase 1 只能做“骨架 + 检索计划预览 + 状态机 + 未确认不得检索”，进入前必须满足：

- [ ] 用户批准 Phase 1 依赖安装清单。
- [ ] 不启动任何 Zotero 写入；只读 Local API。
- [ ] `autoconfig.js` / `zotero-notesync.cfg` 已备份并冻结；未删除。
- [ ] 8765 服务不被 ResearchFlow 调用；如需测试，显式告知数据去向。
- [ ] 所有服务绑定 `127.0.0.1`。
- [ ] 建独立 Python 3.12.14 环境，不使用商店版 `python`。
- [ ] 建立原始文件 SHA-256 基线测试。
- [ ] 建立“未确认计划不得调用连接器”的自动化测试。

**当前结论：** Phase 1 可以做；但真实检索、Zotero 写入、翻译、批注、GROBID 都不能在 Phase 1 直接进入。

---

## 4. 需要在 Phase 0 后向用户确认的最小事项

1. 是否允许停用/移除 Sci-Hub 插件（不涉及删除文献，只改插件状态）。
2. 是否保留 `zotero-notesync.cfg` 自定义注入，还是先移除 autoconfig 注入。
3. 是否允许把 8765 服务从“产品链路”中隔离；是否只保留手动使用。
4. 是否同意 Phase 1 安装 Node/Python 依赖（不安装 GROBID/Docker）。
5. 是否接受“先做检索计划原型，不接真实检索 API”。

以上问题在 Phase 0 不擅自处理；本报告只给出风险和建议顺序。
