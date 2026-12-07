import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Filter, Plan, Provider, QueryPreview, Run, Term } from "../api/types";
import { ConfirmDialog } from "../components/ConfirmDialog";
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
      setNotice("已确认，任务已创建。");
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
      setNotice("任务已创建。");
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
      // Prefill is best-effort; the plan itself is already persisted.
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
  if (plan.status === "confirmed") return run ? "已确认；任务已排队。" : "已确认，可创建任务。";
  if (plan.status === "running") return "任务已创建；Phase 1 外部请求 0 次。";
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
        detail: item.rationale,
        enable: () => onMutate(() => api.updateFilter(plan.plan_id, item.filter_id, { enabled: true }), "建议条件已启用，需要重新确认。")
      })),
    ...plan.terms
      .filter((item) => item.origin === "system_suggestion" && !item.enabled)
      .map((item) => ({
        key: "term-" + item.term_id,
        kind: "术语",
        title: item.term,
        detail: item.evidence,
        enable: () => onMutate(() => api.updateTerm(plan.plan_id, item.term_id, { enabled: true }), "建议术语已启用，需要重新确认。")
      }))
  ];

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
          <button type="button" className="link-button back-link" onClick={onBack}>← 新建</button>
          <span className="eyebrow">02 / Plan preview · 检索计划</span>
          <div className="preview-title-row">
            <div>
              <h1>{plan.topic || "未命名检索计划"}</h1>
              <p className="preview-sub">{plan.research_question}</p>
              <button type="button" className="link-button question-toggle" onClick={() => setEditingQuestion((value) => !value)}>
                {editingQuestion ? "收起" : "改研究问题"}
              </button>
            </div>
            <div className="preview-badges">
              <StatusPill status={plan.status} />
              <span className="revision-chip">rev {plan.plan_revision}</span>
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
            <div><dt>来源</dt><dd>{enabledProviders.map((item) => item.provider_name).join("、") || "无"}</dd></div>
            <div><dt>时间</dt><dd>{dateText}</dd></div>
            <div><dt>类型</dt><dd>{typeText}</dd></div>
            <div><dt>语言</dt><dd>{languageText}</dd></div>
            <div><dt>排除</dt><dd>{exclusionText}</dd></div>
          </dl>
          <p className="preview-output">执行后输出：数量未知 · Phase 1 不执行连接器</p>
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
            <span>请核对 revision {plan.plan_revision} 后重新确认。</span>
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
            <h2>建议但未启用</h2>
            <span>{suggestions.length} 项 · 系统建议，需用户选择</span>
          </div>
          {suggestions.length > 0 ? (
            <div className="suggested-list">
              {suggestions.map((item) => (
                <div className="suggested-row" key={item.key}>
                  <span className="suggested-kind">{item.kind}</span>
                  <div className="suggested-main">
                    <strong>{item.title}</strong>
                    <p>{item.detail}</p>
                  </div>
                  <button type="button" className="btn btn-secondary" disabled={busy} onClick={item.enable}>启用</button>
                </div>
              ))}
            </div>
          ) : (
            <p className="suggested-empty">无待确认建议。</p>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>术语</h2>
            <span>{enabledTerms} / {plan.terms.length} 启用</span>
          </div>
          <div className="term-groups">
            {groups.map(([group, terms]) => (
              <div className="term-group" key={group}>
                <div className="term-group-head">
                  <span>{group}</span>
                  <em>{terms.filter((term) => term.enabled).length} / {terms.length}</em>
                </div>
                <ul className="term-list">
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
            <button type="button" className="link-button add-term-toggle" onClick={() => setAddOpen(true)}>+ 添加术语</button>
          )}
        </section>

        <details className="card">
          <summary className="card-summary">
            <h2>限制条件</h2>
            <span>{enabledFilters} 项生效 · {plan.assumptions.length} 项默认</span>
          </summary>
          <div className="card-body">
            <div className="filter-list">
              {plan.filters.map((filter) => (
                <FilterRow key={filter.filter_id} planId={plan.plan_id} filter={filter} busy={busy} onMutate={onMutate} />
              ))}
              {plan.filters.length === 0 ? <p className="empty">没有任何限制条件：时间、类型、语言、期刊均为不限。</p> : null}
            </div>
            <h3 className="sub-head">未填写字段的默认处理</h3>
            <table className="assumption-table">
              <thead><tr><th>字段</th><th>处理</th><th>来源</th><th>理由</th></tr></thead>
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
            <p className="foot-note">修改限制条件后，原确认自动失效。</p>
          </div>
        </details>

        <details className="card">
          <summary className="card-summary">
            <h2>检索式与来源</h2>
            <span>{plan.query_previews.length} 条 · {enabledProviders.length} 个来源 · {plan.coverage_gaps.length} 条缺口</span>
          </summary>
          <div className="card-body">
            <div className="query-list">
              {plan.query_previews.map((preview) => {
                const provider = plan.providers.find((item) => item.provider_name === preview.provider);
                return (
                  <QueryCard key={preview.provider} planId={plan.plan_id} preview={preview} provider={provider} busy={busy} onMutate={onMutate} />
                );
              })}
              {plan.query_previews.length === 0 ? <p className="empty">没有启用任何来源。</p> : null}
            </div>
            <h3 className="sub-head">来源能力</h3>
            <div className="provider-list">
              {plan.providers.map((provider) => (
                <ProviderRow key={provider.provider_row_id} planId={plan.plan_id} provider={provider} busy={busy} onMutate={onMutate} />
              ))}
            </div>
            <h3 className="sub-head">覆盖缺口</h3>
            <ul className="plain-list">{plan.coverage_gaps.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        </details>

        <details className="card">
          <summary className="card-summary">
            <h2>纳入 / 排除 / 排序</h2>
            <span>{plan.exclusion_criteria.length ? "有排除条件" : "排除为空"}</span>
          </summary>
          <div className="card-body">
            <div className="three-col">
              <div className="mini-card">
                <h3>纳入</h3>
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
            <h2>授权范围</h2>
            <span>确认 ≠ 下载 / 上传 / 写 Zotero</span>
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
              <p>Phase 1 不执行连接器。</p>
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
            <div className="rail-links">
              <button type="button" className="link-button" onClick={onEdit}>编辑条件</button>
              <button type="button" className="link-button" onClick={onSaveTemplate}>存模板</button>
              <button type="button" className="link-button danger" onClick={onCancel} disabled={busy || plan.status === "cancelled" || plan.status === "completed"}>取消</button>
            </div>
          </div>
          <p className="rail-warning">确认 ≠ 下载全文 / 写 Zotero / 覆盖文件。</p>
        </div>
      </aside>

      {canConfirm ? (
        <div className="mobile-confirm-bar">
          <div>
            <strong>rev {plan.plan_revision} · {enabledProviders.length} 个来源</strong>
            <span>未确认不得创建任务</span>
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
      <div className="filter-actions">
        <span className={"filter-state " + (filter.enabled ? "on" : "")}>{filter.enabled ? "生效" : "关闭"}</span>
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
    <li className={"term-item" + (term.enabled ? "" : " is-off")}>
      {editing ? (
        <div className="term-edit">
          <input className="term-input" value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="编辑术语" />
          <button type="button" className="link-button" disabled={busy || !draft.trim()} onClick={() => {
            onMutate(() => api.updateTerm(planId, term.term_id, { term: draft.trim() }), "术语已修改，需要重新确认。");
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
              onChange={(event) => onMutate(() => api.updateTerm(planId, term.term_id, { enabled: event.target.checked }), "术语状态已更新，需要重新确认。")}
            />
            <span className="term-text">{term.term}</span>
          </label>
          <span className={"lang-tag lang-" + term.language}>{term.language === "zh" ? "中" : term.language === "en" ? "EN" : "其他"}</span>
          <span className={"prov " + term.origin} title={ORIGIN_LABELS[term.origin] ?? term.origin}>{ORIGIN_SHORT[term.origin] ?? term.origin}</span>
          <button type="button" className="term-action" title="编辑术语" onClick={() => setEditing(true)}>改</button>
        </>
      )}
      {confirmRemove ? (
        <button type="button" className="term-action danger" disabled={busy} onClick={() => {
          onMutate(() => api.removeTerm(planId, term.term_id), "术语已移除，需要重新确认。");
          setConfirmRemove(false);
        }}>确认移除</button>
      ) : (
        <button type="button" className="term-action" title="移除术语" onClick={() => setConfirmRemove(true)}>×</button>
      )}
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
        onMutate(() => api.addTerm(planId, { concept_group: group.trim(), term: term.trim(), language, origin: "user_specified" }), "术语已添加，需要重新确认。");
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
      <details className="mini-details">
        <summary>语法与限制</summary>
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
            onChange={(event) => onMutate(() => api.updateProvider(planId, provider.provider_row_id, event.target.checked), "来源开关已更新，需要重新确认。")}
          />
          <span>{provider.provider_name}</span>
        </label>
        <span className={"filter-state " + (provider.enabled ? "on" : "")}>{provider.enabled ? "启用" : "关闭"}</span>
      </div>
      <p>{provider.capability_note}</p>
      <p className="muted">局限：{provider.limitation_note}</p>
    </div>
  );
}

export function AuthorizationBox({ plan }: { plan: Plan }) {
  return (
    <div className="authorization-box static">
      <p className="auth-summary">确认检索不等于授权下载全文、上传 PDF、写入 Zotero 或覆盖文件。</p>
      <ul className="auth-grant">{plan.authorization.grants.map((item) => <li key={item}>允许：{item}</li>)}</ul>
      <ul className="auth-deny">{plan.authorization.does_not_grant.map((item) => <li key={item}>不授权：{item}</li>)}</ul>
      <p className="auth-note">{plan.authorization.scope_note}</p>
      <p className="auth-phase">{plan.authorization.phase1_note}</p>
    </div>
  );
}
