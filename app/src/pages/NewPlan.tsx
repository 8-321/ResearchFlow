import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { api, ApiError } from "../api/client";
import type { Template } from "../api/types";
import { ChipGroup } from "../components/ChipGroup";
import { LiveSummary } from "../components/LiveSummary";
import { datePreview, formStateFromPlan, initialFormState, toStructured, validateForm, type FormIssues, type FormState } from "../lib/form";
import { DIMENSION_OPTIONS, LANGUAGE_OPTIONS, LITERATURE_OPTIONS, METRIC_SCHEMES, PROVIDER_INFO, PURPOSE_OPTIONS } from "../lib/options";
import { DEMO_SENTENCE, DEMO_TOPIC, IS_DEMO } from "../demo/mock";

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

const demoFormState: FormState | (() => FormState) = IS_DEMO
  ? { ...initialFormState(), topic: DEMO_TOPIC, object: "材料", dimensions: ["材料", "机理"], literatureTypes: ["review"], dateMode: "last_5", languages: ["en"] }
  : initialFormState;

export function NewPlan({ templates, onCreated }: NewPlanProps) {
  const [state, setState] = useState<FormState>(demoFormState);
  const [naturalText, setNaturalText] = useState(IS_DEMO ? DEMO_SENTENCE : "");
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
      : "通过表单创建查找方案：" + (state.topic.trim() || "未命名主题");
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
          <span className="eyebrow">01 / 简单查找</span>
          <h1>你想找什么资料？</h1>
          <p>用大白话说就行。没填的地方默认不限，不会偷偷排除。</p>
        </header>

        <section className="panel">
          <div className="section-head">
            <span className="section-index">01</span>
            <h2>用一句话说</h2>
            <span className="section-meta">可以随便写</span>
          </div>
          <textarea
            id="request"
            className="natural-input"
            aria-label="描述你要找的资料"
            placeholder="例如：我想找近五年关于纤维素摩擦发电机的综述，重点是原理和可穿戴传感器。"
            value={naturalText}
            onChange={(event) => {
              setNaturalText(event.target.value);
              setActiveTemplate(null);
            }}
            rows={4}
            maxLength={4000}
          />
          <div className="input-meta">
            <span>{naturalText.length > 0 ? naturalText.length + " / 4000" : ""}</span>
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
            <h2>再补几个选择</h2>
            <span>都可以不填</span>
          </div>

          <div className="grid-2">
            <Field label="你想研究什么" required error={issues.topic} htmlFor="topic">
              <input
                id="topic"
                ref={topicRef}
                value={state.topic}
                onChange={(event) => update("topic", event.target.value)}
                placeholder="例如：纤维素基摩擦纳米发电机"
                autoComplete="off"
              />
            </Field>
            <Field label="用在什么对象上" htmlFor="object">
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
            legend="要哪类资料"
            name="literature-types"
            hint="不确定就选“全部类型”。"
            options={LITERATURE_OPTIONS}
            multiple
            selected={state.literatureTypes}
            onChange={(next) => update("literatureTypes", next)}
            clearLabel="全部类型"
          />

          <fieldset className="field date-field" data-testid="date-field">
            <legend className="field-label">什么时候的</legend>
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
            legend="要什么语言"
            name="languages"
            hint="不确定就选“不限语言”。"
            options={LANGUAGE_OPTIONS}
            multiple
            selected={state.languages}
            onChange={(next) => update("languages", next)}
            clearLabel="不限语言"
          />

        </section>

        <details className="panel more">
          <summary>高级设置 <span>来源 · 关键词 · 期刊 · 纳入/排除</span></summary>
          <div className="more-body">
            <fieldset className="field source-field" data-testid="providers">
              <legend className="field-label">从哪里找</legend>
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
              <p className="field-hint">默认自动选两个学术库；测试版不会真的联网。</p>
            </fieldset>

            <div className="grid-2">
              <Field label="期刊" htmlFor="venue">
                <input id="venue" value={state.venue} onChange={(event) => update("venue", event.target.value)} placeholder="例如：Nature Energy" />
              </Field>
              <Field label="作者" htmlFor="authors">
                <input id="authors" value={state.authors} onChange={(event) => update("authors", event.target.value)} placeholder="姓名、ORCID 或机构" />
              </Field>
            </div>

            <div className="metrics-box">
              <label className="switch-row">
                <input type="checkbox" checked={state.metricsMode === "enabled"} onChange={(event) => update("metricsMode", event.target.checked ? "enabled" : "disabled")} />
                <span>按期刊指标筛选（专业）</span>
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
              legend="重点看哪些方面"
              name="dimensions"
              hint="只帮你扩展关键词，不会拿来排除资料。"
              options={DIMENSION_OPTIONS.map((item) => ({ value: item, label: item }))}
              multiple
              selected={state.dimensions}
              onChange={(next) => update("dimensions", next)}
              clearLabel="不限"
            />

            <fieldset className="field">
              <legend className="field-label">全文怎么拿</legend>
              <div className="radio-stack">
                {[
                  { value: "unrestricted", label: "不限" },
                  { value: "oa_preferred", label: "优先找免费全文（不排除其他）" },
                  { value: "oa_only_legal", label: "只找合法免费全文（只影响之后下载）" }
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
              <Field label="你打算用来做什么" htmlFor="purpose">
                <select id="purpose" value={state.purpose} onChange={(event) => update("purpose", event.target.value)}>
                  {PURPOSE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </Field>
              <Field label="备注（可选）" htmlFor="notes">
                <input id="notes" value={state.notes} onChange={(event) => update("notes", event.target.value)} placeholder="可选，仅本机保存" />
              </Field>
            </div>

            <div className="grid-2">
              <Field label="一定要包含" htmlFor="inclusion">
                <textarea id="inclusion" rows={2} value={state.inclusionText} onChange={(event) => update("inclusionText", event.target.value)} placeholder="一行一条，默认空" />
              </Field>
              <Field label="一定不要" htmlFor="exclusion">
                <textarea id="exclusion" rows={2} value={state.exclusionText} onChange={(event) => update("exclusionText", event.target.value)} placeholder="一行一条，默认空" />
              </Field>
            </div>
          </div>
        </details>

        {error ? <div className="form-error page-error" role="alert">{error}</div> : null}

        <div className="submit-bar">
          <span>只生成方案，不会真的下载。</span>
          <button type="submit" className="btn btn-primary btn-lg" disabled={submitting} data-testid="submit-plan">
            {submitting ? "正在整理…" : "生成查找方案"}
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
