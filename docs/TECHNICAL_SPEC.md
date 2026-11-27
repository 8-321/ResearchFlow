# ResearchFlow 技术规格（Phase 1）

## 1. 解析器：确定性规则，不是模型

文件：`backend/app/services/rules.py`  
入口：`parse_request(text, structured) -> ParseResult`

### 1.1 输入合并

- 自然语言原文逐字保存在 `search_plans.user_request_original`，不裁剪、不改写。
- 结构化表单字段优先于自然语言推断；两者合并为同一份 `scope`。
- 解析结果写入 `search_plan_terms / filters / assumptions / providers`，不直接执行。

### 1.2 概念与术语

- 内置 40+ 材料/器件领域概念（纤维素、摩擦纳米发电机、水凝胶、钙钛矿、锂离子电池、石墨烯、MOF、COF、催化剂等）。
- 每个概念包含中文主词、英文标准译名、相关扩展词。
- 先按长度降序匹配，避免“膜”命中“纤维素纳米纤维薄膜”这类子串；同一 term 去重。
- 概念来源：
  - `user_specified`：表单“研究领域/主题”或“研究对象”直接命中；
  - `user_implied`：自然语言命中；
  - `user_translation`：标准英文译名；
  - `system_suggestion`：扩展同义词，默认 `enabled=false`，不进入检索。

### 1.3 时间

| 输入 | 结果 |
|---|---|
| 未提时间 | `mode=unrestricted`，显示“不限时间” |
| 近 3/5/10 年 | `mode=custom`，起始 = 当前年 - (N-1)，结束 = 当前年 |
| 2020–2024 | `mode=custom`，起止按用户值 |
| 2020 年以来 | 起始 2020，结束当前年 |

所有时间都转成明确起止年份；过滤器标签显示“近5年（2022–2026，含当年）”。

### 1.4 语言

- 中文 → `zh`；英文 → `en`；其他语言 → `other`。
- 未提语言 → 空数组，UI 显示“不限”，不得默认英文。
- 来源不支持的语言条件不生成非法参数：OpenAlex 只为 zh/en 生成 `language:`；`other` 转成局限说明并留给客户端后置核验。

### 1.5 文献类型

- 综述 / 系统综述 / Meta-analysis / 原创研究论文 / 方法论文 / 会议论文 / 专利 / 学位论文 / 其他。
- “综述”只选综述，不自动排除研究论文；“高质量综述”只产生期刊指标建议，不自动加时间/语言/分区。
- Crossref 没有独立“综述”类型，映射为 `journal-article` 并注明需后置筛选。

### 1.6 排除条件

- 用户明确写“排除专利/排除 XX”才写入 `exclusion_criteria`。
- 未提排除 → 空列表，UI 显示“无，这是默认状态”。
- 排除项不会反向变成“已选文献类型”。
- Phase 1 不把排除项编译成 NOT 语法；覆盖缺口里明确写出，Phase 2 逐来源实现。

### 1.7 关注维度

- 材料、制备方法、结构、机理、性能、应用、表征、可靠性、工艺、算法。
- 维度用于结果组织与阅读重点，不编译为来源过滤器；假设表标注“关注维度用于结果组织与阅读重点，不编译为来源过滤器”。
- 用户明确选择时写入研究问题（“重点关注……”），但不作为隐性排除条件。

### 1.8 警告

- 无法识别主题：`POST /parse` 返回 422 `topic_required`，不生成空泛检索式。
- 期刊指标提到但缺指标体系/年份/阈值：生成 `system_suggestion` 过滤器，`enabled=false`。
- 同名作者：只记录名称，不做自动合并，提示后续消歧。

## 2. 查询式编译器

文件：`backend/app/services/query_compiler.py`  
输入：已启用术语、`scope`、已启用来源；输出：每个来源一条预览字符串 + 字段语法说明 + 局限 + `not_executed=true`。

| 来源 | 生成字段 | 说明 |
|---|---|---|
| OpenAlex | `search=("term" OR ...) AND (...)`；显式条件追加 `filter=` | 主题检索是 title_and_abstract.search；期刊需 source ID，本阶段不生成；专利覆盖有限 |
| Crossref | `query.bibliographic=...`；显式条件追加 `filter=` | 无独立综述类型；不支持语言过滤；排除未编译 |
| Semantic Scholar | `query=...`；`year=`、`publicationTypes=` | 需 API key；中文覆盖有限；不支持语言过滤 |
| CORE | `q=...` | 年份/类型过滤参数待 Phase 2 核验；无 key 配额低 |
| Unpaywall | `applicable=false` | 仅按 DOI 查 OA 位置，不支持主题检索 |

**硬规则：**

- 用户没指定的字段，绝不生成 filter。
- 所有引号转义；所有预览标“未执行”。
- 同一概念组内 OR，不同概念组 AND。
- 不支持的条件写进 `limitations`，不静默丢弃。

## 3. 计划服务与默认假设

文件：`backend/app/services/plan_service.py`

默认值（缺失时）：

| 字段 | 默认 | 是否限制检索 |
|---|---|---|
| 时间 | 不限时间 | 否 |
| 文献类型 | 全部类型 | 否 |
| 语言 | 不限 | 否 |
| 期刊 | 不限 | 否 |
| 期刊指标 | 不启用 | 否 |
| 作者 | 不限 | 否 |
| 关注维度 | 不限 | 否 |
| 全文偏好 | 不限 | 否 |
| 排除条件 | 无 | 否 |
| 检索目的 | 常规领域调研 | 否 |

过滤器字段：`field / operator / value / origin / restrictive / enabled / confirmed_by_user / label / rationale / sort_order`。

授权对象 `authorization`：

- grants：执行当前 revision 的文献元数据检索。
- does_not_grant：下载全文 PDF、上传 PDF 到云端/第三方、写入 Zotero、覆盖/修改本地文件、翻译 PDF、调用 8765。
- Phase 1 note：未接入连接器，即使确认也不会发起外部请求。

## 4. 状态机与门禁

文件：`backend/app/domain/plan_state.py`

- 限制性字段：`research_question / topic / object / scope / inclusion_criteria / exclusion_criteria`，以及术语开关/删除、过滤器开关、来源开关。
- 非限制性字段：`notes`。
- 限制性修改：`plan_revision + 1`，状态回 `preview_ready`，清空 `confirmed_at / confirmed_revision`。
- 确认：必须 `confirmed_by_user=true` 且 `acknowledged_scope=true`，否则 422 `confirmation_incomplete`。
- 建 run：`assert_can_run` 校验状态、确认时间、确认 revision；不满足返回 409。
- 已有 `queued/running` run 时重复创建返回 409 `run_already_exists`。

## 5. 前端

技术栈：React 19.3.1 + TypeScript 5.9 + Vite 7.3.8 + Vitest 3 + Testing Library。

### 5.1 新建页

- 自然语言文本框：保留原文；模板只填充，不执行。
- 结构化字段：主题（必填）、对象、维度、文献类型、时间、语言、期刊、指标、作者、来源、全文偏好、纳入/排除、目的、备注。
- 右侧 LiveSummary：实时显示“当前理解”；未填=不限；明确“未填写不构成排除”。
- 提交后创建 plan 并立即 parse，跳转预览。

### 5.2 预览页

- 研究问题可编辑；修改即触发 revision+1 与失效提示。
- 条件/默认假设表：来源徽章（用户指定/用户隐含/系统建议）。
- 概念组：术语可改、可删、可开关；扩展同义词默认关闭。
- 各来源检索式：字段语法说明 + 局限 + “未执行”。
- 纳入/排除/排序三分栏；排序建议不等于排除。
- 覆盖缺口、执行摘要、授权范围。
- 确认弹窗：必须勾选；明示“确认检索 ≠ 下载/上传/写 Zotero/覆盖文件”。
- 运行记录：显示 queued、0 连接器调用、Phase 1 不执行。

### 5.3 响应式

- 1180px 以下单列，侧栏变为静态。
- 820px 以下：网格顶栏、合规横幅两行、底部固定确认条 `mobile-confirm-bar`。
- 390px 下品牌/徽章不重叠；≤344px 时徽章与 API 状态纵向堆叠；无横向滚动。

## 6. 错误与审计

- 统一错误体：`{"error":{"code":"...","message":"..."}}`。
- 审计动作：`plan.create / plan.parse / plan.confirm / plan.edit / plan.cancel / run.create`。
- 审计快照包含 plan_id、status、revision、topic 等；不存密码/密钥/token。
- 所有写操作在事务中；失败回滚，不留下半条 run/job。

## 7. 不在本阶段

- 真实连接器、分页/速率/重试、原始响应保存。
- 任务执行器与 running/failed/retry。
- 全文下载、原件哈希登记、Zotero 读写、翻译。
- AI 解析、嵌入/向量检索、论文精读/批注/报告导出。
