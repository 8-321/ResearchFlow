import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { api, ApiError } from "../api/client";
import type { Template } from "../api/types";
import { ChipGroup } from "../components/ChipGroup";
import { LiveSummary } from "../components/LiveSummary";
import { datePreview, formStateFromPlan, initialFormState, toStructured, validateForm, type FormIssues, type FormState } from "../lib/form";
import { DIMENSION_OPTIONS, LANGUAGE_OPTIONS, LITERATURE_OPTIONS, METRIC_SCHEMES, PROVIDER_INFO, PURPOSE_OPTIONS } from "../lib/options";

interface NewPlanProps {
  templates: Template[];
  onCreated: (planId: string) => void;
}

function Field(props: { label: string; hint?: string; required?: boolean; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className={"field" + (props.error ? " has-error" : "")}>
      <label className="field-label" htmlFor={props.htmlFor}>
        {props.label}
        {props.required ? <span className="required">必填</span> : null}
      </label>
      {props.hint ? <p className="field-hint">{props.hint}</p> : null}
      {props.children}
      {props.error ? <p className="field-error" role="alert">{props.error}</p> : null}
    </div>
  );
}

export function NewPlan({ templates, onCreated }: NewPlanProps) {
  const [state, setState] = useState<FormState>(initialFormState);
  const [naturalText, setNaturalText] = useState("");
  const [activeTemplate, setActiveTemplate] = useState<string | null>(null);
  const [previousText, setPreviousText] = useState<string | null>(null);
  const [issues, setIssues] = useState<FormIssues>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const topicRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem("researchflow.edit-prefill");
    if (!raw) return;
    try {
      const plan = JSON.parse(raw);
      setState(formStateFromPlan(plan));
      setNaturalText(plan.user_request_original ?? "");
    } catch {
      // Ignore malformed prefill; a blank form is still usable.
    } finally {
      sessionStorage.removeItem("researchflow.edit-prefill");
    }
  }, []);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setState((current) => ({ ...current, [key]: value }));
  }

  function pickTemplate(template: Template) {
    if (naturalText.trim() && naturalText !== template.text) setPreviousText(naturalText);
    setNaturalText(template.text);
    setActiveTemplate(template.id);
    setIssues((current) => ({ ...current, topic: undefined }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = validateForm(state, naturalText);
    setIssues(found);
    setError(null);
    if (Object.keys(found).length > 0) {
      if (found.topic) topicRef.current?.focus();
      return;
    }
    const original = naturalText.trim()
      ? naturalText
      : "通过结构化表单创建检索任务：" + (state.topic.trim() || "未命名主题");
    setSubmitting(true);
    try {
      const created = await api.createPlan({
        user_request_original: original,
        structured: toStructured(state),
        template_id: activeTemplate
      });
      const parsed = await api.parsePlan(created.plan_id, toStructured(state));
      onCreated(parsed.plan_id);
    } catch (requestError) {
      if (requestError instanceof ApiError) {
        if (requestError.code === "topic_required") {
          setIssues({ topic: requestError.message });
          topicRef.current?.focus();
        } else {
          setError(requestError.message);
        }
      } else {
        setError(requestError instanceof Error ? requestError.message : "未知错误");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const hint = detectHintsForDate(state);

  return (
    <form className="new-plan" onSubmit={submit} noValidate>
      <div className="new-plan-main">
        <header className="page-intro">
          <span className="eyebrow">01 / New search · 新建检索</span>
          <h1>你要找什么文献？</h1>
          <p>一句话或逐项填写。未填写的条件按“不限”处理，不构成排除。</p>
        </header>

        <section className="panel">
          <div className="section-head">
            <span className="section-index">01</span>
            <h2>需求描述</h2>
            <span className="section-meta">自然语言 / 模板</span>
          </div>
          <textarea
            id="request"
            className="natural-input"
            aria-label="描述你要找的文献"
            placeholder="例如：纤维素基摩擦纳米发电机，近五年综述，重点关注摩擦起电机理和可穿戴传感。"
            value={naturalText}
            onChange={(event) => {
              setNaturalText(event.target.value);
              setActiveTemplate(null);
            }}
            rows={4}
            maxLength={4000}
          />
          <div className="input-meta">
            <span>{naturalText.length} / 4000</span>
            {previousText !== null ? (
              <button type="button" className="link-button" onClick={() => {
                setNaturalText(previousText);
                setPreviousText(null);
                setActiveTemplate(null);
              }}>恢复原输入</button>
            ) : null}
          </div>
          {templates.length > 0 ? (
            <div className="template-row">
              <span className="mini-label">模板</span>
              {templates.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className={"template-chip" + (activeTemplate === template.id ? " is-active" : "")}
                  title={template.description}
                  onClick={() => pickTemplate(template)}
                >
                  {template.title}
                </button>
              ))}
            </div>
          ) : null}
        </section>

        <section className="panel">
          <div className="panel-head">
            <span className="section-index">02</span>
            <h2>条件</h2>
            <span>不填 = 不限</span>
          </div>

          <div className="grid-2">
            <Field label="研究主题" required error={issues.topic} htmlFor="topic">
              <input
                id="topic"
                ref={topicRef}
                value={state.topic}
                onChange={(event) => update("topic", event.target.value)}
                placeholder="例如：纤维素基摩擦纳米发电机"
                autoComplete="off"
              />
            </Field>
            <Field label="研究对象" htmlFor="object">
              <input
                id="object"
                value={state.object}
                onChange={(event) => update("object", event.target.value)}
                placeholder="材料、器件、结构、人群等"
                autoComplete="off"
              />
            </Field>
          </div>

          <ChipGroup
            legend="文献类型"
            name="literature-types"
            hint="不选 = 全部类型"
            options={LITERATURE_OPTIONS}
            multiple
            selected={state.literatureTypes}
            onChange={(next) => update("literatureTypes", next)}
            clearLabel="全部类型"
          />

          <fieldset className="field date-field" data-testid="date-field">
            <legend className="field-label">发表时间</legend>
            <div className="segmented">
              {[
                { value: "unrestricted", label: "不限" },
                { value: "last_3", label: "近 3 年" },
                { value: "last_5", label: "近 5 年" },
                { value: "last_10", label: "近 10 年" },
                { value: "custom", label: "自定义" }
              ].map((option) => (
                <label key={option.value} className={"segment" + (state.dateMode === option.value ? " is-active" : "")}>
                  <input
                    type="radio"
                    name="date-mode"
                    value={option.value}
                    checked={state.dateMode === option.value}
                    onChange={() => update("dateMode", option.value as FormState["dateMode"])}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
            {state.dateMode === "custom" ? (
              <div className="year-row">
                <input inputMode="numeric" value={state.dateStart} onChange={(event) => update("dateStart", event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="起始年" aria-label="起始年份" />
                <span className="year-dash">—</span>
                <input inputMode="numeric" value={state.dateEnd} onChange={(event) => update("dateEnd", event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="结束年" aria-label="结束年份" />
              </div>
            ) : null}
            <p className="computed">{datePreview(state)}{hint ? " · " + hint : ""}</p>
            {issues.date ? <p className="field-error" role="alert">{issues.date}</p> : null}
          </fieldset>

          <ChipGroup
            legend="语言"
            name="languages"
            hint="不选 = 不限语言，不默认只检索英文"
            options={LANGUAGE_OPTIONS}
            multiple
            selected={state.languages}
            onChange={(next) => update("languages", next)}
            clearLabel="不限语言"
          />

          <fieldset className="field source-field" data-testid="providers">
            <legend className="field-label">数据来源</legend>
            <div className="source-row">
              {PROVIDER_INFO.map((provider) => {
                const checked = state.providers.includes(provider.name);
                return (
                  <label key={provider.name} className={"source-chip" + (checked ? " is-checked" : "")} title={provider.capability + " " + provider.limitation}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => update("providers", checked ? state.providers.filter((item) => item !== provider.name) : [...state.providers, provider.name])}
                    />
                    <span>{provider.name}</span>
                  </label>
                );
              })}
            </div>
            <p className="field-hint">默认 OpenAlex + Crossref；不发起请求。</p>
          </fieldset>
        </section>

        <details className="panel more">
          <summary>更多条件 <span>期刊 · 作者 · 指标 · 纳入/排除</span></summary>
          <div className="more-body">
            <div className="grid-2">
              <Field label="期刊 / 出版物" htmlFor="venue">
                <input id="venue" value={state.venue} onChange={(event) => update("venue", event.target.value)} placeholder="例如：Nature Energy" />
              </Field>
              <Field label="作者 / 团队" htmlFor="authors">
                <input id="authors" value={state.authors} onChange={(event) => update("authors", event.target.value)} placeholder="姓名、ORCID 或机构" />
              </Field>
            </div>

            <div className="metrics-box">
              <label className="switch-row">
                <input type="checkbox" checked={state.metricsMode === "enabled"} onChange={(event) => update("metricsMode", event.target.checked ? "enabled" : "disabled")} />
                <span>启用期刊指标筛选</span>
              </label>
              {state.metricsMode === "enabled" ? (
                <div className="grid-3">
                  <label className="sub-field">指标体系
                    <select value={state.metricsScheme} onChange={(event) => update("metricsScheme", event.target.value)}>
                      {METRIC_SCHEMES.map((scheme) => <option key={scheme.value} value={scheme.value}>{scheme.label}</option>)}
                    </select>
                  </label>
                  <label className="sub-field">阈值
                    <input value={state.metricsValue} onChange={(event) => update("metricsValue", event.target.value)} placeholder="例如：Q1" />
                  </label>
                  <label className="sub-field">年份
                    <input inputMode="numeric" value={state.metricsYear} onChange={(event) => update("metricsYear", event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="2025" />
                  </label>
                </div>
              ) : null}
              {issues.metrics ? <p className="field-error" role="alert">{issues.metrics}</p> : null}
            </div>

            <ChipGroup
              legend="关注维度"
              name="dimensions"
              hint="只影响术语扩展，不构成过滤条件。"
              options={DIMENSION_OPTIONS.map((item) => ({ value: item, label: item }))}
              multiple
              selected={state.dimensions}
              onChange={(next) => update("dimensions", next)}
              clearLabel="不限"
            />

            <fieldset className="field">
              <legend className="field-label">全文偏好</legend>
              <div className="radio-stack">
                {[
                  { value: "unrestricted", label: "不限" },
                  { value: "oa_preferred", label: "优先开放获取（不排除其他）" },
                  { value: "oa_only_legal", label: "仅合法开放获取（只影响获取阶段）" }
                ].map((option) => (
                  <label key={option.value} className="radio-line">
                    <input
                      type="radio"
                      name="fulltext"
                      value={option.value}
                      checked={state.fulltextPreference === option.value}
                      onChange={() => update("fulltextPreference", option.value as FormState["fulltextPreference"])}
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="grid-2">
              <Field label="检索目的" htmlFor="purpose">
                <select id="purpose" value={state.purpose} onChange={(event) => update("purpose", event.target.value)}>
                  {PURPOSE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </Field>
              <Field label="备注" htmlFor="notes">
                <input id="notes" value={state.notes} onChange={(event) => update("notes", event.target.value)} placeholder="可选，仅本机保存" />
              </Field>
            </div>

            <div className="grid-2">
              <Field label="纳入条件" htmlFor="inclusion">
                <textarea id="inclusion" rows={2} value={state.inclusionText} onChange={(event) => update("inclusionText", event.target.value)} placeholder="一行一条，默认空" />
              </Field>
              <Field label="排除条件" htmlFor="exclusion">
                <textarea id="exclusion" rows={2} value={state.exclusionText} onChange={(event) => update("exclusionText", event.target.value)} placeholder="一行一条，默认空" />
              </Field>
            </div>
          </div>
        </details>

        {error ? <div className="form-error page-error" role="alert">{error}</div> : null}

        <div className="submit-bar">
          <span>只生成预览，不检索、不下载。</span>
          <button type="submit" className="btn btn-primary btn-lg" disabled={submitting} data-testid="submit-plan">
            {submitting ? "正在解析…" : "生成检索计划"}
          </button>
        </div>
      </div>

      <aside className="new-plan-side">
        <LiveSummary state={state} naturalText={naturalText} />
      </aside>
    </form>
  );
}

function detectHintsForDate(state: FormState): string {
  if (state.dateMode !== "custom") return "";
  const start = state.dateStart ? Number(state.dateStart) : null;
  const end = state.dateEnd ? Number(state.dateEnd) : null;
  if (start && end && start > end) return "起止年份需要调整";
  return "";
}
