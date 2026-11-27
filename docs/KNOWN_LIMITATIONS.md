# 已知限制（Phase 1）

> 原则：不能验证的写“未知/待验证”，不把计划写成已完成。

## 1. 功能限制

| 限制 | 影响 | 计划 |
|---|---|---|
| 解析器是确定性规则，不是 AI | 领域外主题、复杂句式、长尾同义词识别有限；内置 40+ 材料/器件概念 | Phase 2 可接模型，但必须保留规则兜底与来源标注 |
| 排除条件未编译 | `exclusion_criteria` 只保存/展示，不生成 NOT/后置过滤 | Phase 2 逐来源核验 |
| 期刊名未解析为 source ID | OpenAlex 不生成期刊 filter；Crossref 只生成 `query.container-title` | Phase 2 接 source 解析 |
| 期刊指标未进入查询式 | 指标只作为过滤器展示/排序建议，不传递到来源 | Phase 2 做后置过滤与来源核验 |
| 作者只取首位 | OpenAlex 只生成首位作者的 `raw_author_name.search` | Phase 2 做作者消歧与多作者 OR |
| 关注维度不进入检索式 | 维度只影响研究问题与阅读重点 | 设计如此；避免把“结构/机理”当关键词造成噪音 |
| 保存模板只在浏览器 localStorage | 换浏览器/清缓存会丢失；不入库、无版本 | Phase 2 服务端模板表 |
| 无计划列表页 | 只能通过 URL/最近计划 API 访问 | Phase 2 加工作台 |
| 无删除计划 API | 只能重置数据库 | Phase 2 加受控删除 |

## 2. 连接器与执行器

- Phase 1 没有任何真实连接器；`query_previews` 是字符串预览，未对真实 API 验证。
- run 只到 `queued`；`jobs.status=blocked_in_phase1`；没有 `running/completed/failed` 执行器。
- 没有任务重试/取消 API；失败/恢复只验证到“任务创建事务回滚 + 重试”。
- 没有速率限制、分页、原始响应保存、schema 验证。

## 3. 数据与文件

- 不读取 Zotero 条目/附件/批注；不调用 Zotero Local API；不写 Zotero。
- 不下载 PDF；不生成译文；不修改原件；`data/originals` 在 Phase 1 为空。
- 不调用 `127.0.0.1:8765`；只探测端口。
- Sci-Hub 插件只做 P0 横幅提示，不调用、不移除；移除需用户在 Zotero 中自行操作。
- 数据库无加密；依赖 Windows 用户 ACL。
- 审计日志可被本机用户修改；无哈希链/防篡改。

## 4. 安全

- 无鉴权：本机任意进程可调用 API；只监听 127.0.0.1。
- 无 CSP；无速率限制。
- `redact` 只覆盖常见 key 名与 `key=value` 形式；任意编码/变形密钥可能漏过。
- 前端 localStorage 模板可能含研究主题；不上传，但共用电脑需注意。

## 5. 验证边界

- 真实网络环境、代理、API 配额、来源字段变化均未验证。
- Windows 之外的系统未测试；本机为 Windows 11。
- 未做压力/并发测试；SQLite `BEGIN IMMEDIATE` 适合单用户，不是多用户并发方案。
- 未做可访问性（屏幕阅读器）完整审计；只做了键盘可用与对比度基本检查。

## 6. 明确不在 Phase 1

全文获取、Zotero 管理、双语 PDF、红黄蓝批注、图表解释、多论文对比、研究空白、科研绘图、Word/Excel/PDF 导出、AI 写作。这些在 PRD 的 Phase 3–10，未开始。
