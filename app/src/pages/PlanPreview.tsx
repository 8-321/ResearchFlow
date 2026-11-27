import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Filter, Plan, Provider, QueryPreview, Run, Term } from "../api/types";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Section } from "../components/Section";
import { StatusPill } from "../components/StatusPill";
import { ORIGIN_LABELS } from "../lib/options";

interface PlanPreviewProps {
  planId: string;
  onBack: () => void;
}

export function formatTime(value: string | null): string {
  if (!value) return "—";
  return value.replace("T", " ").replace("+08:00", "");
}

export function PlanPreview({ planId, onBack }: PlanPreviewProps) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invalidatedFrom, setInvalidatedFrom] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [run, setRun] = useState<Run | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api.getPlan(planId)
      .then(async (loaded) => {
        if (!alive) return;
        setPlan(loaded);
        setLoadError(null);
        const history = await api.getRuns(planId).catch(() => null);
        if (alive && history && history.runs.length > 0) setRun(history.runs[0]);
      })
      .catch((requestError) => { if (alive) setLoadError(requestError instanceof Error ? requestError.message : "加载失败"); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [planId]);

  function apply(next: Plan) {
    setPlan((current) => {
      if (current && (current.status === "confirmed" || current.status === "running") && next.status === "preview_ready") {
        setInvalidatedFrom(current.confirmed_revision ?? current.plan_revision);
      }
      return next;
    });
  }

  async function mutate(action: () => Promise<Plan>, success?: string) {
    setBusy(true);
    setError(null);
    try {
      const next = await action();
      apply(next);
      if (success) setNotice(success);
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  async function confirmAndRun() {
    if (!plan) return;
    setBusy(true);
    setError(null);
    try {
      await api.confirmPlan(plan.plan_id);
      const created = await api.createRun(plan.plan_id);
      const refreshed = await api.getPlan(plan.plan_id);
      setPlan(refreshed);
      setRun(created);
      setDialogOpen(false);
      setNotice("检索计划已确认，任务已创建；Phase 1 未发起任何外部请求。");
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "确认失败");
      const refreshed = await api.getPlan(plan.plan_id).catch(() => null);
      if (refreshed) setPlan(refreshed);
    } finally {
      setBusy(false);
    }
  }

  async function startRun() {
    if (!plan) return;
    setBusy(true);
    setError(null);
    try {
      const created = await api.createRun(plan.plan_id);
      const refreshed = await api.getPlan(plan.plan_id);
      setPlan(refreshed);
      setRun(created);
      setNotice("检索任务已创建；Phase 1 未发起任何外部请求。");
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "创建任务失败");
    } finally {
      setBusy(false);
    }
  }

  function editConditions() {
    if (!plan) return;
    try {
      sessionStorage.setItem("researchflow.edit-prefill", JSON.stringify(plan));
    } catch {
      // Prefill is best-effort; the plan itself is already persisted on the server.
    }
    onBack();
  }

  if (loading) {
    return <div className="preview-loading"><div className="spinner" aria-hidden="true" /><p>正在读取检索计划…</p></div>;
  }
  if (loadError || !plan) {
    return (
      <div className="preview-loading">
        <p className="form-error" role="alert">{loadError ?? "计划不存在"}</p>
        <button type="button" className="btn btn-ghost" onClick={onBack}>返回新建</button>
      </div>
    );
  }

  return (
    <>
      <PreviewView
        plan={plan}
        busy={busy}
        notice={notice}
        error={error}
        invalidatedFrom={invalidatedFrom}
        run={run}
        onBack={onBack}
        onDismissNotice={() => setNotice(null)}
        onMutate={mutate}
        onOpenDialog={() => setDialogOpen(true)}
        onStartRun={startRun}
        onEdit={editConditions}
        onCancel={() => mutate(() => api.cancelPlan(plan.plan_id), "计划已取消；草稿保留，可继续编辑恢复。")}
        onSaveTemplate={() => {
          try {
            const key = "researchflow.saved-templates";
            const existing = JSON.parse(localStorage.getItem(key) ?? "[]");
            existing.unshift({ saved_at: new Date().toISOString(), plan_id: plan.plan_id, topic: plan.topic, revision: plan.plan_revision, scope: plan.scope, terms: plan.terms });
            localStorage.setItem(key, JSON.stringify(existing.slice(0, 30)));
            setNotice("已保存到本机模板库（Phase 1 仅存浏览器 localStorage，不入库）。");
          } catch {
            setError("浏览器本地存储不可用，未保存模板。");
          }
        }}
      />
      {dialogOpen ? (
        <ConfirmDialog
          plan={plan}
          busy={busy}
          error={error}
          onClose={() => setDialogOpen(false)}
          onConfirm={confirmAndRun}
        />
      ) : null}
    </>
  );
}

interface PreviewViewProps {
  plan: Plan;
  busy: boolean;
  notice: string | null;
  error: string | null;
  invalidatedFrom: number | null;
  run: Run | null;
  onBack: () => void;
  onDismissNotice: () => void;
  onMutate: (action: () => Promise<Plan>, success?: string) => void;
  onOpenDialog: () => void;
  onCancel: () => void;
  onSaveTemplate: () => void;
  onStartRun: () => void;
  onEdit: () => void;
}

export function PreviewView({
  plan,
  busy,
  notice,
  error,
  invalidatedFrom,
  run,
  onBack,
  onDismissNotice,
  onMutate,
  onOpenDialog,
  onCancel,
  onSaveTemplate,
  onStartRun,
  onEdit
}: PreviewViewProps) {
  const [question, setQuestion] = useState(plan.research_question);
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => { setQuestion(plan.research_question); }, [plan.research_question]);

  const groups = useMemo(() => {
    const map = new Map<string, Term[]>();
    for (const term of plan.terms) {
      const list = map.get(term.concept_group) ?? [];
      list.push(term);
      map.set(term.concept_group, list);
    }
    return Array.from(map.entries());
  }, [plan.terms]);

  const enabledProviders = plan.providers.filter((item) => item.enabled);
  const canConfirm = plan.status === "preview_ready";

  return (
    <div className="preview">
      <div className="preview-main">
        <div className="preview-head">
          <button type="button" className="link-button back-link" onClick={onBack}>← 新建检索任务</button>
          <div className="preview-title-row">
            <div>
              <span className="eyebrow">Plan preview · {plan.plan_id}</span>
              <h1>{plan.topic || "未命名检索计划"}</h1>
              <p className="preview-sub">{plan.research_question}</p>
            </div>
            <div className="preview-badges">
              <StatusPill status={plan.status} />
              <span className="revision-chip">revision {plan.plan_revision}</span>
            </div>
          </div>
          <dl className="meta-strip">
            <div><dt>创建</dt><dd>{formatTime(plan.created_at)}</dd></div>
            <div><dt>更新</dt><dd>{formatTime(plan.updated_at)}</dd></div>
            <div><dt>确认</dt><dd>{formatTime(plan.confirmed_at)}</dd></div>
            <div><dt>解析规则</dt><dd>{plan.parse_rule_version ?? "—"}</dd></div>
          </dl>
        </div>

        {notice ? (
          <div className="notice" role="status">
            <span>{notice}</span>
            <button type="button" className="link-button" onClick={onDismissNotice}>关闭</button>
          </div>
        ) : null}

        {invalidatedFrom !== null ? (
          <div className="banner banner-warn" role="alert" data-testid="invalidated-banner">
            <strong>条件已修改，原确认已失效。</strong>
            <span>revision {invalidatedFrom} 的确认不再有效；请核对 revision {plan.plan_revision} 后重新确认。</span>
          </div>
        ) : null}

        {error ? <div className="form-error page-error" role="alert">{error}</div> : null}

        {plan.warnings.length > 0 ? (
          <div className="banner banner-warn">
            <strong>需要你补充或核对</strong>
            <ul>{plan.warnings.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        ) : null}

        <Section index="01" title="研究目标 / 问题" lead="可编辑；修改会使当前确认失效。">
          <textarea
            className="question-input"
            value={question}
            rows={3}
            onChange={(event) => setQuestion(event.target.value)}
            aria-label="研究问题"
          />
          <div className="inline-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy || question.trim() === plan.research_question}
              onClick={() => onMutate(() => api.patchPlan(plan.plan_id, { research_question: question.trim() }), "研究问题已保存，需要重新确认。")}
            >
              保存研究问题
            </button>
            <span>用户原话：{plan.user_request_original.slice(0, 120)}{plan.user_request_original.length > 120 ? "…" : ""}</span>
          </div>
        </Section>

        <Section index="02" title="条件与默认假设" lead="只有“用户指定”会进入检索；默认项明确标为不限，不构成排除。">
          <div className="provenance-legend">
            <span className="prov user_specified">用户指定</span>
            <span className="prov system_suggestion">建议，待确认</span>
            <span className="prov default">默认 / 不限</span>
          </div>
          <div className="filter-list">
            {plan.filters.map((filter) => (
              <FilterRow key={filter.filter_id} planId={plan.plan_id} filter={filter} busy={busy} onMutate={onMutate} />
            ))}
            {plan.filters.length === 0 ? <p className="empty">没有任何限制性条件：时间、类型、语言、期刊均为不限。</p> : null}
          </div>

          <h3 className="sub-head">默认假设（未填写字段）</h3>
          <table className="assumption-table">
            <thead>
              <tr><th>字段</th><th>当前处理</th><th>来源</th><th>理由</th></tr>
            </thead>
            <tbody>
              {plan.assumptions.map((assumption) => (
                <tr key={assumption.assumption_id}>
                  <td>{assumption.default_label}</td>
                  <td className={assumption.user_choice ? "" : "is-unrestricted"}>{assumption.default_value}</td>
                  <td>
                    <span className={"prov " + (assumption.user_choice ? "user_specified" : "default")}>
                      {assumption.user_choice ? "用户指定" : "默认 / 不限"}
                    </span>
                  </td>
                  <td className="muted">{assumption.rationale}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section index="03" title="概念组与术语" lead="核心术语默认启用；扩展同义词默认关闭，需你确认。">
          <div className="term-groups">
            {groups.map(([group, terms]) => (
              <div className="term-group" key={group}>
                <header>
                  <h3>{group}</h3>
                  <span>{terms.filter((term) => term.enabled).length} / {terms.length} 启用</span>
                </header>
                <ul>
                  {terms.map((term) => (
                    <TermRow key={term.term_id} planId={plan.plan_id} term={term} busy={busy} onMutate={onMutate} />
                  ))}
                </ul>
              </div>
            ))}
            {groups.length === 0 ? <p className="empty">尚未生成术语。</p> : null}
          </div>

          {addOpen ? (
            <AddTermForm planId={plan.plan_id} busy={busy} onMutate={onMutate} onClose={() => setAddOpen(false)} />
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => setAddOpen(true)}>+ 添加术语</button>
          )}
        </Section>

        <Section index="04" title="各来源检索式" lead="每个来源分别生成；不同字段语法不混用。Phase 1 仅预览，不执行。">
          <div className="query-list">
            {plan.query_previews.map((preview) => {
              const provider = plan.providers.find((item) => item.provider_name === preview.provider);
              return (
                <QueryCard
                  key={preview.provider}
                  planId={plan.plan_id}
                  preview={preview}
                  provider={provider}
                  busy={busy}
                  onMutate={onMutate}
                />
              );
            })}
            {plan.query_previews.length === 0 ? <p className="empty">没有启用任何来源，因此没有检索式。请至少启用一个来源。</p> : null}
          </div>

          <h3 className="sub-head">来源开关与能力说明</h3>
          <div className="provider-list">
            {plan.providers.map((provider) => (
              <ProviderRow key={provider.provider_row_id} planId={plan.plan_id} provider={provider} busy={busy} onMutate={onMutate} />
            ))}
          </div>
        </Section>

        <Section index="05" title="纳入 / 排除 / 排序" lead="三者分开显示；排除条件默认空，系统不会暗中添加。">
          <div className="three-col">
            <div className="mini-card">
              <h3>纳入条件</h3>
              {plan.inclusion_criteria.length ? (
                <ul>{plan.inclusion_criteria.map((item) => <li key={item}>{item}</li>)}</ul>
              ) : <p className="empty">未指定（不额外限制）</p>}
            </div>
            <div className="mini-card">
              <h3>排除条件</h3>
              {plan.exclusion_criteria.length ? (
                <ul>{plan.exclusion_criteria.map((item) => <li key={item}>{item}</li>)}</ul>
              ) : <p className="empty">无。这是默认状态。</p>}
              {plan.exclusion_criteria.length ? (
                <p className="mini-note">排除项当前仅记录；Phase 2 才会按来源核验 NOT 或后置过滤语法。</p>
              ) : null}
            </div>
            <div className="mini-card">
              <h3>排序规则</h3>
              <ul>
                {plan.sort_rules.length ? plan.sort_rules.map((rule, index) => <li key={index}>{String(rule.label ?? rule.rule ?? "规则")}</li>) : (
                  <>
                    <li>相关性（默认，不改变纳入范围）</li>
                    <li className="muted">期刊指标仅作展示/排序建议，未启用。</li>
                  </>
                )}
              </ul>
            </div>
          </div>
        </Section>

        <Section index="06" title="来源能力与覆盖缺口" lead="明确哪些来源已启用、哪些没启用，以及可能的遗漏。">
          <div className="provider-cards">
            {plan.providers.filter((item) => item.enabled).map((provider) => (
              <div className="mini-card" key={provider.provider_row_id}>
                <h3>{provider.provider_name}<span className="tag tag-on">已启用</span></h3>
                <p>{provider.capability_note}</p>
                <p className="muted">局限：{provider.limitation_note}</p>
              </div>
            ))}
            {enabledProviders.length === 0 ? <p className="empty">未启用任何来源。</p> : null}
          </div>
          <div className="gap-box">
            <h3>覆盖缺口（不隐瞒）</h3>
            <ul>{plan.coverage_gaps.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        </Section>

        <Section index="07" title="执行摘要与授权范围" lead="确认前最后核对：来源、查询式、限制条件、执行范围。">
          <div className="exec-grid">
            <div><span>启用来源</span><strong>{enabledProviders.map((item) => item.provider_name).join("、") || "无"}</strong></div>
            <div><span>启用术语</span><strong>{plan.terms.filter((term) => term.enabled).length} 个</strong></div>
            <div><span>限制性条件</span><strong>{plan.filters.filter((item) => item.enabled).length} 项</strong></div>
            <div><span>检索式</span><strong>{plan.query_previews.length} 条</strong></div>
          </div>
          <AuthorizationBox plan={plan} />
        </Section>
      </div>

      <aside className="preview-rail">
        <div className="rail-card rail-status">
          <div className="rail-top">
            <StatusPill status={plan.status} />
            <span className="revision-chip">rev {plan.plan_revision}</span>
          </div>
          <p className="rail-note">
            {plan.status === "preview_ready" && "计划尚未确认。未确认的计划无法创建检索任务。"}
            {plan.status === "confirmed" && (run ? "任务已排队（Phase 1 不执行连接器）；计划保持已确认，避免显示虚假的“执行中”。" : "已确认当前 revision；下一步可创建检索任务。")}
            {plan.status === "running" && "任务已创建。Phase 1 未接入连接器，外部请求 0 次。"}
            {plan.status === "cancelled" && "计划已取消；编辑条件后可恢复为待确认。"}
          </p>
          {run ? (
            <div className="run-box" data-testid="run-box">
              <span className="eyebrow">Run created</span>
              <code>{run.run_id}</code>
              <dl>
                <div><dt>状态</dt><dd>{run.status === "queued" ? "已排队（未执行）" : run.status}</dd></div>
                <div><dt>连接器调用</dt><dd>{run.connector_calls} 次</dd></div>
                <div><dt>模式</dt><dd>{run.execution_mode}</dd></div>
              </dl>
              <p>{run.note}</p>
            </div>
          ) : null}

          <div className="rail-actions">
            {canConfirm ? (
              <button type="button" className="btn btn-primary" disabled={busy || enabledProviders.length === 0} onClick={onOpenDialog} data-testid="open-confirm">
                确认并开始检索
              </button>
            ) : null}
            {plan.status === "confirmed" && !run ? (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={onStartRun}>创建检索任务</button>
            ) : null}
            <button type="button" className="btn btn-secondary" onClick={onEdit}>编辑条件</button>
            <button type="button" className="btn btn-ghost" onClick={onSaveTemplate}>保存为模板</button>
            <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy || plan.status === "cancelled" || plan.status === "completed"}>
              取消计划
            </button>
          </div>
          <p className="rail-warning">
            确认检索 ≠ 授权下载全文、上传 PDF、写入 Zotero 或覆盖文件。这些都是独立的高影响操作。
          </p>
        </div>

        <div className="rail-card">
          <h3>本次来源</h3>
          <ul className="rail-list">
            {plan.providers.map((provider) => (
              <li key={provider.provider_row_id} className={provider.enabled ? "" : "is-off"}>
                <span>{provider.provider_name}</span>
                <em>{provider.enabled ? "启用" : "未启用"}</em>
              </li>
            ))}
          </ul>
        </div>

        <div className="rail-card">
          <h3>纠错与恢复</h3>
          <p>任何限制性条件修改都会让 revision 加 1、清空确认时间，并回到“待确认”。备注修改不影响确认。</p>
        </div>
      </aside>

      {canConfirm ? (
        <div className="mobile-confirm-bar">
          <div>
            <strong>revision {plan.plan_revision} · {enabledProviders.length} 个来源</strong>
            <span>未确认不得创建检索任务</span>
          </div>
          <button type="button" className="btn btn-primary" onClick={onOpenDialog} disabled={busy || enabledProviders.length === 0}>确认计划</button>
        </div>
      ) : null}
    </div>
  );
}

function FilterRow({
  planId,
  filter,
  busy,
  onMutate
}: {
  planId: string;
  filter: Filter;
  busy: boolean;
  onMutate: (action: () => Promise<Plan>, success?: string) => void;
}) {
  return (
    <div className={"filter-row" + (filter.enabled ? "" : " is-off")}>
      <label className="toggle">
        <input
          type="checkbox"
          checked={filter.enabled}
          disabled={busy}
          onChange={(event) => onMutate(() => api.updateFilter(planId, filter.filter_id, { enabled: event.target.checked }), "过滤条件已更新，需要重新确认。")}
          aria-label={"启用或关闭：" + filter.label}
        />
        <span className="toggle-track" aria-hidden="true" />
      </label>
      <div className="filter-text">
        <div className="filter-label">
          {filter.label}
          <span className={"prov " + filter.origin}>{ORIGIN_LABELS[filter.origin] ?? filter.origin}</span>
        </div>
        <p>{filter.rationale}</p>
      </div>
      <span className={"filter-state " + (filter.enabled ? "on" : "")}>{filter.enabled ? "进入检索" : "不生效"}</span>
    </div>
  );
}

function TermRow({
  planId,
  term,
  busy,
  onMutate
}: {
  planId: string;
  term: Term;
  busy: boolean;
  onMutate: (action: () => Promise<Plan>, success?: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(term.term);
  const [confirmRemove, setConfirmRemove] = useState(false);

  return (
    <li className={"term-row" + (term.enabled ? "" : " is-off")}>
      <span className={"lang-tag lang-" + term.language}>{term.language === "zh" ? "中" : term.language === "en" ? "EN" : "其他"}</span>
      {editing ? (
        <input
          className="term-input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label="编辑术语"
        />
      ) : (
        <span className="term-text">{term.term}</span>
      )}
      <span className={"prov " + term.origin}>{ORIGIN_LABELS[term.origin] ?? term.origin}</span>
      <div className="term-actions">
        {editing ? (
          <>
            <button type="button" className="link-button" disabled={busy || !draft.trim()} onClick={() => {
              onMutate(() => api.updateTerm(planId, term.term_id, { term: draft.trim() }), "术语已修改，需要重新确认。");
              setEditing(false);
            }}>保存</button>
            <button type="button" className="link-button" onClick={() => { setDraft(term.term); setEditing(false); }}>取消</button>
          </>
        ) : (
          <button type="button" className="link-button" onClick={() => setEditing(true)}>改</button>
        )}
        <label className="mini-toggle">
          <input
            type="checkbox"
            checked={term.enabled}
            disabled={busy}
            onChange={(event) => onMutate(() => api.updateTerm(planId, term.term_id, { enabled: event.target.checked }), "术语状态已更新，需要重新确认。")}
          />
          启用
        </label>
        {confirmRemove ? (
          <button type="button" className="link-button danger" disabled={busy} onClick={() => {
            onMutate(() => api.removeTerm(planId, term.term_id), "术语已移除，需要重新确认。");
            setConfirmRemove(false);
          }}>确认移除</button>
        ) : (
          <button type="button" className="link-button danger" onClick={() => setConfirmRemove(true)}>移除</button>
        )}
      </div>
    </li>
  );
}

function AddTermForm({
  planId,
  busy,
  onMutate,
  onClose
}: {
  planId: string;
  busy: boolean;
  onMutate: (action: () => Promise<Plan>, success?: string) => void;
  onClose: () => void;
}) {
  const [group, setGroup] = useState("");
  const [term, setTerm] = useState("");
  const [language, setLanguage] = useState<"zh" | "en" | "other">("zh");

  return (
    <div className="add-term">
      <input value={group} onChange={(event) => setGroup(event.target.value)} placeholder="概念组，例如：纤维素" aria-label="概念组" />
      <input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="术语，例如：cellulose nanofibril" aria-label="新术语" />
      <select value={language} onChange={(event) => setLanguage(event.target.value as "zh" | "en" | "other")} aria-label="术语语言">
        <option value="zh">中文</option>
        <option value="en">英文</option>
        <option value="other">其他</option>
      </select>
      <button
        type="button"
        className="btn btn-secondary"
        disabled={busy || !group.trim() || !term.trim()}
        onClick={() => {
          onMutate(() => api.addTerm(planId, { concept_group: group.trim(), term: term.trim(), language, origin: "user_specified" }), "术语已添加，需要重新确认。");
          onClose();
        }}
      >
        添加
      </button>
      <button type="button" className="link-button" onClick={onClose}>取消</button>
    </div>
  );
}

function QueryCard({
  planId,
  preview,
  provider,
  busy,
  onMutate
}: {
  planId: string;
  preview: QueryPreview;
  provider: Provider | undefined;
  busy: boolean;
  onMutate: (action: () => Promise<Plan>, success?: string) => void;
}) {
  const enabled = provider?.enabled ?? false;
  return (
    <article className={"query-card" + (enabled ? "" : " is-off")}>
      <header>
        <div>
          <h3>{preview.provider}</h3>
          <span className="tag tag-muted">未执行</span>
          {preview.applicable ? null : <span className="tag tag-warn">不生成主题检索式</span>}
        </div>
        {provider ? (
          <label className="mini-toggle">
            <input
              type="checkbox"
              checked={enabled}
              disabled={busy}
              onChange={(event) => onMutate(() => api.updateProvider(planId, provider.provider_row_id, event.target.checked), "来源开关已更新，需要重新确认。")}
            />
            启用
          </label>
        ) : null}
      </header>
      <pre className="query-code"><code>{preview.query}</code></pre>
      <p className="query-syntax">{preview.field_syntax_note}</p>
      {preview.limitations.length ? (
        <ul className="query-limits">{preview.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
      ) : null}
    </article>
  );
}

function ProviderRow({
  planId,
  provider,
  busy,
  onMutate
}: {
  planId: string;
  provider: Provider;
  busy: boolean;
  onMutate: (action: () => Promise<Plan>, success?: string) => void;
}) {
  return (
    <div className={"provider-row" + (provider.enabled ? "" : " is-off")}>
      <label className="switch-row compact">
        <input
          type="checkbox"
          checked={provider.enabled}
          disabled={busy}
          onChange={(event) => onMutate(() => api.updateProvider(planId, provider.provider_row_id, event.target.checked), "来源开关已更新，需要重新确认。")}
        />
        <span>{provider.provider_name}</span>
      </label>
      <p>{provider.capability_note}</p>
      <p className="muted">{provider.limitation_note}</p>
      <span className={"filter-state " + (provider.enabled ? "on" : "")}>{provider.enabled ? "已启用" : "未启用"}</span>
    </div>
  );
}

export function AuthorizationBox({ plan }: { plan: Plan }) {
  return (
    <div className="authorization-box static">
      <div>
        <h3>本次确认授权什么</h3>
        <ul className="auth-grant">{plan.authorization.grants.map((item) => <li key={item}>{item}</li>)}</ul>
      </div>
      <div>
        <h3>不授权什么</h3>
        <ul className="auth-deny">{plan.authorization.does_not_grant.map((item) => <li key={item}>{item}</li>)}</ul>
      </div>
      <p className="auth-note">{plan.authorization.scope_note}</p>
      <p className="auth-phase">{plan.authorization.phase1_note}</p>
    </div>
  );
}
