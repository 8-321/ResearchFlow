import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Filter, Plan, Provider, QueryPreview, Run, Term } from "../api/types";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { IS_DEMO } from "../demo/mock";
import { StatusPill } from "../components/StatusPill";
import { LANGUAGE_OPTIONS, LITERATURE_OPTIONS, ORIGIN_LABELS } from "../lib/options";

interface PlanPreviewProps {
  planId: string;
  onBack: () => void;
}

const ORIGIN_SHORT: Record<string, string> = {
  user_specified: "用户",
  user_implied: "原文",
  user_translation: "译名",
  system_suggestion: "建议",
  default: "默认"
};

const EDITION = IS_DEMO ? "演示版" : "测试版";

export function formatTime(value: string | null): string {
  if (!value) return "—";
  return value.replace("T", " ").replace("+08:00", "");
}

function selectedLabels(values: string[], options: readonly { value: string; label: string }[]): string {
  return values.map((value) => options.find((option) => option.value === value)?.label ?? value).join("、");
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
      setNotice("已确认，开始查找。");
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
      setNotice("查找已开始。");
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "开始查找失败");
    } finally {
      setBusy(false);
    }
  }

  function editConditions() {
    if (!plan) return;
    try {
      sessionStorage.setItem("researchflow.edit-prefill", JSON.stringify(plan));
    } catch {
      // Prefill is best-effort; the plan itself is already persisted.
    }
    onBack();
  }

  if (loading) {
    return <div className="preview-loading"><div className="spinner" aria-hidden="true" /><p>正在整理方案…</p></div>;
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
        onCancel={() => mutate(() => api.cancelPlan(plan.plan_id), "计划已取消。")}
        onSaveTemplate={() => {
          try {
            const key = "researchflow.saved-templates";
            const existing = JSON.parse(localStorage.getItem(key) ?? "[]");
            existing.unshift({ saved_at: new Date().toISOString(), plan_id: plan.plan_id, topic: plan.topic, revision: plan.plan_revision, scope: plan.scope, terms: plan.terms });
            localStorage.setItem(key, JSON.stringify(existing.slice(0, 30)));
            setNotice("已保存到本机模板库。");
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

function statusNote(plan: Plan, run: Run | null): string {
  if (plan.status === "preview_ready") return "尚未确认。";
  if (plan.status === "confirmed") return run ? "已确认，已经排上队。" : "已确认，可以开始查找。";
  if (plan.status === "running") return "查找已开始；" + EDITION + "不会联网，外部请求 0 次。";
  if (plan.status === "cancelled") return "已取消，编辑后可恢复。";
  if (plan.status === "completed") return "已完成。";
  if (plan.status === "failed") return "执行失败，请检查后重试。";
  return "草稿。";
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
  const [editingQuestion, setEditingQuestion] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [showTermTools, setShowTermTools] = useState(false);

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
  const enabledTerms = plan.terms.filter((term) => term.enabled).length;
  const enabledFilters = plan.filters.filter((item) => item.enabled).length;
  const canConfirm = plan.status === "preview_ready";

  const typeText = selectedLabels(plan.scope.publication_types?.selected ?? [], LITERATURE_OPTIONS) || "全部类型";
  const languageText = selectedLabels(plan.scope.languages?.selected ?? [], LANGUAGE_OPTIONS) || "不限";
  const dateText = plan.scope.date_range?.display ?? "不限";
  const exclusionText = plan.exclusion_criteria.length ? plan.exclusion_criteria.join("、") : "无";
  const suggestions = [
    ...plan.filters
      .filter((item) => item.origin === "system_suggestion" && !item.enabled)
      .map((item) => ({
        key: "filter-" + item.filter_id,
        kind: "条件",
        title: item.label,
        detail: "系统觉得可能有用，但默认不开；你点了才会生效。",
        enable: () => onMutate(() => api.updateFilter(plan.plan_id, item.filter_id, { enabled: true }), "建议条件已启用，需要重新确认。")
      })),
    ...plan.terms
      .filter((item) => item.origin === "system_suggestion" && !item.enabled)
      .map((item) => ({
        key: "term-" + item.term_id,
        kind: "关键词",
        title: item.term,
        detail: "",
        enable: () => onMutate(() => api.updateTerm(plan.plan_id, item.term_id, { enabled: true }), "关键词已加上，需要重新确认。")
      }))
  ];

  const hasTermSuggestions = suggestions.some((item) => item.kind === "关键词");

  function saveQuestion() {
    const next = question.trim();
    if (!next || next === plan.research_question) {
      setEditingQuestion(false);
      return;
    }
    onMutate(() => api.patchPlan(plan.plan_id, { research_question: next }), "研究问题已保存，需要重新确认。");
    setEditingQuestion(false);
  }

  return (
    <div className={"preview plan-status-" + plan.status}>
      <div className="preview-main">
        <header className="preview-head">
          <button type="button" className="link-button back-link" onClick={onBack}>← 返回修改</button>
          <span className="eyebrow">02 / 查找方案</span>
          <div className="preview-title-row">
            <div>
              <h1>{plan.topic || "还没起名字"}</h1>
              <p className="preview-sub">{plan.research_question}</p>
              <p className="plain-summary">
                一句话：去 {enabledProviders.length} 个学术库，找 {dateText} 的 {typeText}，语言 {languageText}；
                {exclusionText === "无" ? "不额外排除任何内容。" : "排除：" + exclusionText + "。"}
              </p>
              <button type="button" className="link-button question-toggle" onClick={() => setEditingQuestion((value) => !value)}>
                {editingQuestion ? "收起" : "改一下这句话"}
              </button>
            </div>
            <div className="preview-badges">
              <StatusPill status={plan.status} />
              <span className="revision-chip">第 {plan.plan_revision} 版</span>
            </div>
          </div>

          {editingQuestion ? (
            <div className="question-edit">
              <textarea
                className="question-input"
                value={question}
                rows={2}
                onChange={(event) => setQuestion(event.target.value)}
                aria-label="研究问题"
              />
              <div className="inline-actions">
                <button type="button" className="btn btn-secondary" disabled={busy || !question.trim()} onClick={saveQuestion}>保存</button>
                <button type="button" className="link-button" onClick={() => { setQuestion(plan.research_question); setEditingQuestion(false); }}>取消</button>
              </div>
            </div>
          ) : null}

          <dl className="summary-strip">
            <div><dt>从哪里找</dt><dd>{enabledProviders.length ? enabledProviders.length + " 个学术库" : "还没选"}</dd></div>
            <div><dt>什么时候</dt><dd>{dateText}</dd></div>
            <div><dt>要什么</dt><dd>{typeText}</dd></div>
            <div><dt>语言</dt><dd>{languageText}</dd></div>
            <div><dt>不要什么</dt><dd>{exclusionText}</dd></div>
          </dl>
          <p className="preview-output">会找到多少篇：现在不知道 · {EDITION}只生成方案，不联网</p>
        </header>

        {notice ? (
          <div className="notice" role="status">
            <span>{notice}</span>
            <button type="button" className="link-button" onClick={onDismissNotice}>关闭</button>
          </div>
        ) : null}

        {invalidatedFrom !== null ? (
          <div className="banner banner-warn" role="alert" data-testid="invalidated-banner">
            <strong>条件已修改，原确认已失效。</strong>
            <span>请核对第 {plan.plan_revision} 版后重新确认。</span>
          </div>
        ) : null}

        {plan.warnings.length > 0 ? (
          <div className="banner banner-warn">
            <strong>需要核对</strong>
            <ul>{plan.warnings.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        ) : null}

        {error ? <div className="form-error page-error" role="alert">{error}</div> : null}

        <section className="card suggested-card">
          <div className="card-head">
            <h2>可以再加，但还没启用</h2>
            <span>{suggestions.length} 条 · 你点了才会生效</span>
          </div>
          {suggestions.length > 0 ? (
            <>
              {hasTermSuggestions ? <p className="suggested-lead">带英文的是系统猜的近义词，点“启用”才会加入搜索。</p> : null}
              <div className="suggested-list">
              {suggestions.map((item) => (
                <div className="suggested-row" key={item.key}>
                  <span className="suggested-kind">{item.kind}</span>
                  <div className="suggested-main">
                    <strong>{item.title}</strong>
                    {item.detail ? <p>{item.detail}</p> : null}
                  </div>
                  <button type="button" className="btn btn-secondary" disabled={busy} onClick={item.enable}>启用</button>
                </div>
                ))}
              </div>
            </>
          ) : (
            <p className="suggested-empty">无待确认建议。</p>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>关键词</h2>
            <div className="card-head-actions">
              <span>{enabledTerms} / {plan.terms.length} 个已用</span>
              <button type="button" className="link-button" onClick={() => setShowTermTools((value) => !value)}>
                {showTermTools ? "收起高级" : "高级：编辑关键词"}
              </button>
            </div>
          </div>
          <p className="card-lead">这些词会拿去搜索。不想要的，取消勾选就行。</p>
          <div className="term-groups">
            {groups.map(([group, terms]) => (
              <div className="term-group" key={group}>
                <div className="term-group-head">
                  <span>{group}</span>
                  <em>{terms.filter((term) => term.enabled).length} / {terms.length}</em>
                </div>
                <ul className="term-list">
                  {terms.map((term) => (
                    <TermRow key={term.term_id} planId={plan.plan_id} term={term} busy={busy} onMutate={onMutate} showTools={showTermTools} />
                  ))}
                </ul>
              </div>
            ))}
            {groups.length === 0 ? <p className="empty">还没生成关键词。</p> : null}
          </div>
          {showTermTools ? (
            addOpen ? (
              <AddTermForm planId={plan.plan_id} busy={busy} onMutate={onMutate} onClose={() => setAddOpen(false)} />
            ) : (
              <button type="button" className="link-button add-term-toggle" onClick={() => setAddOpen(true)}>+ 添加关键词</button>
            )
          ) : null}
        </section>

        <details className="card">
          <summary className="card-summary">
            <h2>筛选条件</h2>
            <span>{enabledFilters} 条生效 · {plan.assumptions.length} 条默认</span>
          </summary>
          <div className="card-body">
            <div className="filter-list">
              {plan.filters.map((filter) => (
                <FilterRow key={filter.filter_id} planId={plan.plan_id} filter={filter} busy={busy} onMutate={onMutate} />
              ))}
              {plan.filters.length === 0 ? <p className="empty">没有任何筛选条件：时间、类型、语言、期刊都不限。</p> : null}
            </div>
            <h3 className="sub-head">没填的地方，我会怎么处理</h3>
            <table className="assumption-table">
              <thead><tr><th>项目</th><th>怎么处理</th><th>谁定的</th><th>为什么</th></tr></thead>
              <tbody>
                {plan.assumptions.map((assumption) => (
                  <tr key={assumption.assumption_id}>
                    <td>{assumption.default_label}</td>
                    <td className={assumption.user_choice ? "" : "is-unrestricted"}>{assumption.default_value}</td>
                    <td><span className={"prov " + (assumption.user_choice ? "user_specified" : "default")}>{assumption.user_choice ? "用户指定" : "默认 / 不限"}</span></td>
                    <td className="muted">{assumption.rationale}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="foot-note">改了筛选条件，就要重新确认一次。</p>
          </div>
        </details>

        <details className="card">
          <summary className="card-summary">
            <h2>搜索命令与来源（专业）</h2>
            <span>给专业人员看 · 一般不用改</span>
          </summary>
          <div className="card-body">
            <div className="query-list">
              {plan.query_previews.map((preview) => {
                const provider = plan.providers.find((item) => item.provider_name === preview.provider);
                return (
                  <QueryCard key={preview.provider} planId={plan.plan_id} preview={preview} provider={provider} busy={busy} onMutate={onMutate} />
                );
              })}
              {plan.query_previews.length === 0 ? <p className="empty">没有选任何来源。</p> : null}
            </div>
            <h3 className="sub-head">这些来源能查什么</h3>
            <div className="provider-list">
              {plan.providers.map((provider) => (
                <ProviderRow key={provider.provider_row_id} planId={plan.plan_id} provider={provider} busy={busy} onMutate={onMutate} />
              ))}
            </div>
            <h3 className="sub-head">可能漏掉什么</h3>
            <ul className="plain-list">{plan.coverage_gaps.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        </details>

        <details className="card">
          <summary className="card-summary">
            <h2>哪些要、哪些不要</h2>
            <span>{plan.exclusion_criteria.length ? "有排除条件" : "排除为空"}</span>
          </summary>
          <div className="card-body">
            <div className="three-col">
              <div className="mini-card">
                <h3>保留</h3>
                {plan.inclusion_criteria.length ? <ul>{plan.inclusion_criteria.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="empty">未指定</p>}
              </div>
              <div className="mini-card">
                <h3>排除</h3>
                {plan.exclusion_criteria.length ? <ul>{plan.exclusion_criteria.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="empty">无</p>}
              </div>
              <div className="mini-card">
                <h3>排序</h3>
                <ul>
                  {plan.sort_rules.length ? plan.sort_rules.map((rule, index) => <li key={index}>{String(rule.label ?? rule.rule ?? "规则")}</li>) : <li>相关性（默认）</li>}
                </ul>
              </div>
            </div>
          </div>
        </details>

        <details className="card">
          <summary className="card-summary">
            <h2>确认后能做什么、不能做什么</h2>
            <span>重要，但不用改</span>
          </summary>
          <div className="card-body">
            <AuthorizationBox plan={plan} />
          </div>
        </details>
      </div>

      <aside className="preview-rail">
        <div className="rail-card">
          <span className="eyebrow">Next / 下一步</span>
          <p className="rail-note">{statusNote(plan, run)}</p>

          {run ? (
            <div className="run-box" data-testid="run-box">
              <code>{run.run_id}</code>
              <dl>
                <div><dt>状态</dt><dd>{run.status === "queued" ? "已排队" : run.status}</dd></div>
                <div><dt>外部请求</dt><dd>{run.connector_calls}</dd></div>
              </dl>
              <p>{EDITION}不会联网。</p>
            </div>
          ) : null}

          <div className="rail-actions">
            {canConfirm ? (
              <button type="button" className="btn btn-primary" disabled={busy || enabledProviders.length === 0} onClick={onOpenDialog} data-testid="open-confirm">
                确认，开始查找
              </button>
            ) : null}
            {plan.status === "confirmed" && !run ? (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={onStartRun}>开始查找</button>
            ) : null}
            <div className="rail-links">
              <button type="button" className="link-button" onClick={onEdit}>改条件</button>
              <button type="button" className="link-button" onClick={onSaveTemplate}>保存方案</button>
              <button type="button" className="link-button danger" onClick={onCancel} disabled={busy || plan.status === "cancelled" || plan.status === "completed"}>取消</button>
            </div>
          </div>
          <p className="rail-warning">确认只代表“可以查”，不代表可以下载或改你的文件。</p>
        </div>
      </aside>

      {canConfirm ? (
        <div className="mobile-confirm-bar">
          <div>
            <strong>第 {plan.plan_revision} 版 · {enabledProviders.length} 个学术库</strong>
            <span>确认后才会开始</span>
          </div>
          <button type="button" className="btn btn-primary" onClick={onOpenDialog} disabled={busy || enabledProviders.length === 0}>确认</button>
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
      <div className="filter-actions">
        <span className={"filter-state " + (filter.enabled ? "on" : "")}>{filter.enabled ? "已启用" : "已关闭"}</span>
        {filter.enabled ? (
          <button
            type="button"
            className="link-button"
            disabled={busy}
            onClick={() => onMutate(() => api.updateFilter(planId, filter.filter_id, { enabled: false }), "已恢复当前项默认，需要重新确认。")}
          >恢复默认</button>
        ) : null}
      </div>
    </div>
  );
}

function TermRow({
  planId,
  term,
  busy,
  onMutate,
  showTools
}: {
  planId: string;
  term: Term;
  busy: boolean;
  onMutate: (action: () => Promise<Plan>, success?: string) => void;
  showTools: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(term.term);
  const [confirmRemove, setConfirmRemove] = useState(false);

  return (
    <li className={"term-item" + (term.enabled ? "" : " is-off")}>
      {showTools && editing ? (
        <div className="term-edit">
          <input className="term-input" value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="编辑关键词" />
          <button type="button" className="link-button" disabled={busy || !draft.trim()} onClick={() => {
            onMutate(() => api.updateTerm(planId, term.term_id, { term: draft.trim() }), "关键词已修改，需要重新确认。");
            setEditing(false);
          }}>保存</button>
          <button type="button" className="link-button" onClick={() => { setDraft(term.term); setEditing(false); }}>取消</button>
        </div>
      ) : (
        <>
          <label className="term-toggle" aria-label={"启用或关闭：" + term.term}>
            <input
              type="checkbox"
              checked={term.enabled}
              disabled={busy}
              onChange={(event) => onMutate(() => api.updateTerm(planId, term.term_id, { enabled: event.target.checked }), "关键词已更新，需要重新确认。")}
            />
            <span className="term-text">{term.term}</span>
          </label>
          {showTools ? (
            <>
              <span className={"lang-tag lang-" + term.language}>{term.language === "zh" ? "中" : term.language === "en" ? "EN" : "其他"}</span>
              <span className={"prov " + term.origin} title={ORIGIN_LABELS[term.origin] ?? term.origin}>{ORIGIN_SHORT[term.origin] ?? term.origin}</span>
              <button type="button" className="term-action" title="编辑术语" onClick={() => setEditing(true)}>改</button>
            </>
          ) : null}
        </>
      )}
      {showTools ? (
        confirmRemove ? (
          <button type="button" className="term-action danger" disabled={busy} onClick={() => {
            onMutate(() => api.removeTerm(planId, term.term_id), "关键词已移除，需要重新确认。");
            setConfirmRemove(false);
          }}>确认移除</button>
        ) : (
          <button type="button" className="term-action" title="移除术语" onClick={() => setConfirmRemove(true)}>×</button>
        )
      ) : null}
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
      <input value={group} onChange={(event) => setGroup(event.target.value)} placeholder="概念组" aria-label="概念组" />
      <input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="术语" aria-label="新术语" />
      <select value={language} onChange={(event) => setLanguage(event.target.value as "zh" | "en" | "other")} aria-label="术语语言">
        <option value="zh">中文</option>
        <option value="en">英文</option>
        <option value="other">其他</option>
      </select>
      <button type="button" className="btn btn-secondary" disabled={busy || !group.trim() || !term.trim()} onClick={() => {
        onMutate(() => api.addTerm(planId, { concept_group: group.trim(), term: term.trim(), language, origin: "user_specified" }), "关键词已添加，需要重新确认。");
        onClose();
      }}>添加</button>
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
          {preview.applicable ? null : <span className="tag tag-warn">这个库不支持主题搜索</span>}
        </div>
        {provider ? (
          <label className="mini-toggle">
            <input
              type="checkbox"
              checked={enabled}
              disabled={busy}
              onChange={(event) => onMutate(() => api.updateProvider(planId, provider.provider_row_id, event.target.checked), "来源已更新，需要重新确认。")}
            />
            用这个库
          </label>
        ) : null}
      </header>
      <pre className="query-code"><code>{preview.query}</code></pre>
      <details className="mini-details">
        <summary>这条命令怎么来的</summary>
        <p className="query-syntax">{preview.field_syntax_note}</p>
        {preview.limitations.length ? <ul className="query-limits">{preview.limitations.map((item) => <li key={item}>{item}</li>)}</ul> : null}
      </details>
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
      <div className="provider-line">
        <label className="switch-row compact">
          <input
            type="checkbox"
            checked={provider.enabled}
            disabled={busy}
            onChange={(event) => onMutate(() => api.updateProvider(planId, provider.provider_row_id, event.target.checked), "来源已更新，需要重新确认。")}
          />
          <span>{provider.provider_name}</span>
        </label>
        <span className={"filter-state " + (provider.enabled ? "on" : "")}>{provider.enabled ? "启用" : "关闭"}</span>
      </div>
      <p>{provider.capability_note}</p>
      <p className="muted">可能漏掉：{provider.limitation_note}</p>
    </div>
  );
}

export function AuthorizationBox({ plan }: { plan: Plan }) {
  return (
    <div className="authorization-box static">
      <p className="auth-summary">确认检索不等于授权下载全文、上传 PDF、写入 Zotero 或覆盖文件。</p>
      <ul className="auth-grant">{plan.authorization.grants.map((item) => <li key={item}>可以做：{item}</li>)}</ul>
      <ul className="auth-deny">{plan.authorization.does_not_grant.map((item) => <li key={item}>不能做：{item}</li>)}</ul>
      <p className="auth-phase">{plan.authorization.phase1_note}</p>
    </div>
  );
}
