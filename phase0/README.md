# ResearchFlow Phase 0 交付包

**执行范围：** PRD 2.1 Phase 0 只读环境审计。  
**结论：** 环境具备启动 Phase 1 骨架的条件；真实检索、Zotero 写入、翻译、GROBID 尚未验证，不能写成已完成。  
**没有执行：** 安装/卸载/更新插件、修改 Zotero 数据、写 Zotero、登录学校图书馆、下载论文、修改 PDF。

## 交付物

| 文件 | 内容 |
|---|---|
| `ENVIRONMENT_AUDIT.md` | 本机、Zotero、Local API、插件、PDF 工具、网络、现有文件组织 |
| `PLUGIN_COMPATIBILITY.csv` | 12 个插件的版本、manifest 兼容范围、许可证、上游状态、风险 |
| `DEPENDENCY_MATRIX.md` | 组件/API/许可证/Python/Windows 条件与采用决策 |
| `TECHNICAL_EVIDENCE.md` | 官方来源、实测事实、修正项、不能写成事实的内容 |
| `RISK_REGISTER.md` | P0/P1/P2 风险、影响、缓解、Phase 1 门禁 |
| `PHASE1_PLAN.md` | 检索计划原型、状态机、API、测试、里程碑 |

## 关键实测数字

- Zotero **10.0.8**，数据目录 `E:\Zotero`，Local API 已启用。
- Local API 只读探测：**2,660 items / 30 collections**（审计时）。
- 12 个插件全部 active；**Sci-Hub 插件 active**。
- PDF2zh 后端：Python 3.12.14 + pdf2zh-next 2.10.2 + BabelDOC 0.7.1 + PyMuPDF 1.28.2；当前 8890/7860 未监听。
- 附件路径快照：83 个 Zotero 托管、25 个 `att://`、53 个绝对路径；绝对路径中 38 个当前未找到文件（快照级风险线索）。
- Node 24.19.0、pnpm 12.5.1、uv 0.12.17 可用；Java/Docker 未安装，WSL 无发行版。

## 证据

- `evidence/audit_facts.json`：机器可读本机事实。
- `evidence/plugin_manifests.json`：12 个 XPI 的 manifest 字段与 SHA-256。
- `evidence/sources.json`：37 条公开来源的 URL、HTTP 状态、快照路径、SHA-256。
- `evidence/pages/`、`evidence/text/`：官方页面/仓库快照。

## 下一步

按 `PHASE1_PLAN.md` 做“检索计划预览 + 状态机 + 未确认不得检索”的最小原型。  
**进入 Phase 1 前需要用户批准依赖安装；本轮未安装任何东西。**
