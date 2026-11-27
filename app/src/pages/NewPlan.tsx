import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { api, ApiError } from "../api/client";
import type { Template } from "../api/types";
import { ChipGroup } from "../components/ChipGroup";
import { LiveSummary } from "../components/LiveSummary";
import { Section } from "../components/Section";
import { TemplateCards } from "../components/TemplateCards";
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
      // Ignore a malformed prefill; a blank form is still usable.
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
        <div className="page-intro">
          <span className="eyebrow">Step 1 / 描述需求</span>
          <h1>把一句话，变成可核对的检索计划</h1>
          <p>两种输入汇总到同一份计划：自然语言原样保存，结构化条件逐项标注来源。解析只生成预览，不检索、不下载、不写 Zotero。</p>
        </div>

        <Section index="01" title="描述你要找的文献" lead="保留原始输入，不覆盖、不自动改写。">
          <textarea
            className="natural-input"
            aria-label="描述你要找的文献"
            placeholder="例如：围绕纤维素基摩擦纳米发电机，寻找近五年高质量综述和代表性研究论文，重点关注摩擦起电机理、纤维结构和可穿戴传感应用。"
            value={naturalText}
            onChange={(event) => {
              setNaturalText(event.target.value);
              setActiveTemplate(null);
            }}
            rows={5}
            maxLength={4000}
          />
          <div className="input-meta">
            <span>{naturalText.length} / 4000 字</span>
            <span>原文将逐字保存，用于审计与复查。</span>
          </div>

          <div className="template-head">
            <h3>提示词模板</h3>
            <span>点击只填充文本，不提交检索。</span>
            {previousText !== null ? (
              <button type="button" className="link-button" onClick={() => { setNaturalText(previousText); setPreviousText(null); setActiveTemplate(null); }}>
                恢复我原来的输入
              </button>
            ) : null}
          </div>
          <TemplateCards templates={templates} activeId={activeTemplate} onPick={pickTemplate} />
        </Section>

        <Section index="02" title="结构化条件" lead="未填写的字段一律按“不限”处理，不构成排除。">
          <div className="grid-2">
            <Field label="研究领域 / 主题" required error={issues.topic} htmlFor="topic">
              <input
                id="topic"
                ref={topicRef}
                value={state.topic}
                onChange={(event) => update("topic", event.target.value)}
                placeholder="例如：纤维素基摩擦纳米发电机"
                autoComplete="off"
              />
            </Field>
            <Field label="研究对象" hint="材料、器件、结构、工艺、算法、人群等；不填则不限制。" htmlFor="object">
              <input
                id="object"
                value={state.object}
                onChange={(event) => update("object", event.target.value)}
                placeholder="例如：纤维素纳米纤维薄膜"
                autoComplete="off"
              />
            </Field>
          </div>

          <ChipGroup
            legend="文献类型"
            name="literature-types"
            hint="多选为“任一匹配（OR）”；不选 = 全部类型。系统不会把综述和研究论文互相排除。"
            options={LITERATURE_OPTIONS}
            multiple
            selected={state.literatureTypes}
            onChange={(next) => update("literatureTypes", next)}
            clearLabel="全部类型"
          />

          <fieldset className="field radio-field" data-testid="date-field">
            <legend className="field-label">发表时间</legend>
            <p className="field-hint">默认不限；不得默认近五年。选择“近 N 年”会换算成明确起止年份并显示。</p>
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
                <label>
                  起始年份
                  <input inputMode="numeric" value={state.dateStart} onChange={(event) => update("dateStart", event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="2022" />
                </label>
                <span className="year-dash">—</span>
                <label>
                  结束年份
                  <input inputMode="numeric" value={state.dateEnd} onChange={(event) => update("dateEnd", event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="2026" />
                </label>
              </div>
            ) : null}
            <p className="computed">{datePreview(state)}{hint ? " · " + hint : ""}</p>
            {issues.date ? <p className="field-error" role="alert">{issues.date}</p> : null}
          </fieldset>

          <ChipGroup
            legend="语言"
            name="languages"
            hint="不选 = 不限语言；不会默认只检索英文。来源本身的收录范围会单独说明。"
            options={LANGUAGE_OPTIONS}
            multiple
            selected={state.languages}
            onChange={(next) => update("languages", next)}
            clearLabel="不限语言"
          />

          <details className="advanced">
            <summary>高级：期刊、指标、作者、关注维度</summary>
            <div className="advanced-body">
              <div className="grid-2">
                <Field label="期刊 / 出版物" hint="指定期刊名；不填 = 不限。Phase 2 才会解析为来源 ID。" htmlFor="venue">
                  <input id="venue" value={state.venue} onChange={(event) => update("venue", event.target.value)} placeholder="例如：Nature Energy" />
                </Field>
                <Field label="作者 / 团队" hint="同名作者会在后续阶段提示消歧，不自动合并。" htmlFor="authors">
                  <input id="authors" value={state.authors} onChange={(event) => update("authors", event.target.value)} placeholder="姓名、ORCID、团队或机构" />
                </Field>
              </div>

              <div className="metrics-box">
                <label className="switch-row">
                  <input
                    type="checkbox"
                    checked={state.metricsMode === "enabled"}
                    onChange={(event) => update("metricsMode", event.target.checked ? "enabled" : "disabled")}
                  />
                  <span>启用期刊指标筛选</span>
                  <em>默认关闭；必须填写指标体系、阈值与年份，否则不会生效。</em>
                </label>
                {state.metricsMode === "enabled" ? (
                  <div className="grid-3">
                    <label className="sub-field">
                      指标体系
                      <select value={state.metricsScheme} onChange={(event) => update("metricsScheme", event.target.value)}>
                        {METRIC_SCHEMES.map((scheme) => <option key={scheme.value} value={scheme.value}>{scheme.label}</option>)}
                      </select>
                    </label>
                    <label className="sub-field">
                      阈值
                      <input value={state.metricsValue} onChange={(event) => update("metricsValue", event.target.value)} placeholder="例如：Q1 或 IF ≥ 10" />
                    </label>
                    <label className="sub-field">
                      年份
                      <input inputMode="numeric" value={state.metricsYear} onChange={(event) => update("metricsYear", event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="2025" />
                    </label>
                  </div>
                ) : null}
                {issues.metrics ? <p className="field-error" role="alert">{issues.metrics}</p> : null}
              </div>

              <ChipGroup
                legend="关注维度"
                name="dimensions"
                hint="只影响术语扩展；未选择时不限制。自然语言推断出的维度默认不构成过滤条件。"
                options={DIMENSION_OPTIONS.map((item) => ({ value: item, label: item }))}
                multiple
                selected={state.dimensions}
                onChange={(next) => update("dimensions", next)}
                clearLabel="不限维度"
              />
            </div>
          </details>

          <fieldset className="field provider-field" data-testid="providers">
            <legend className="field-label">数据来源</legend>
            <p className="field-hint">推荐不等于已执行。Phase 1 只展示检索式占位，不发起任何请求。</p>
            <div className="provider-grid">
              {PROVIDER_INFO.map((provider) => {
                const checked = state.providers.includes(provider.name);
                return (
                  <label key={provider.name} className={"provider-card" + (checked ? " is-checked" : "")}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => update("providers", checked ? state.providers.filter((item) => item !== provider.name) : [...state.providers, provider.name])}
                    />
                    <span className="provider-name">{provider.name}</span>
                    <span className="provider-cap">{provider.capability}</span>
                    <span className="provider-lim">{provider.limitation}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="field radio-field">
            <legend className="field-label">获取全文偏好</legend>
            <p className="field-hint">全文可得性只影响后续获取顺序，不会把不可免费下载的文献从检索结果中删除。</p>
            <div className="radio-stack">
              {[
                { value: "unrestricted", label: "不限文献发现范围" },
                { value: "oa_preferred", label: "优先开放获取（不排除其他）" },
                { value: "oa_only_legal", label: "仅查找合法开放获取全文（仅影响获取阶段）" }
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
            <Field label="检索目的" hint="只影响结果组织与报告模板，不增加排除条件。" htmlFor="purpose">
              <select id="purpose" value={state.purpose} onChange={(event) => update("purpose", event.target.value)}>
                {PURPOSE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </Field>
            <Field label="备注" hint="仅本机保存，不参与检索。" htmlFor="notes">
              <input id="notes" value={state.notes} onChange={(event) => update("notes", event.target.value)} placeholder="可选" />
            </Field>
          </div>

          <div className="grid-2">
            <Field label="纳入条件" hint="一行一条；默认空。" htmlFor="inclusion">
              <textarea id="inclusion" rows={3} value={state.inclusionText} onChange={(event) => update("inclusionText", event.target.value)} placeholder="例如：明确报告摩擦电输出性能" />
            </Field>
            <Field label="排除条件" hint="一行一条；默认空。系统不会暗中添加排除项。" htmlFor="exclusion">
              <textarea id="exclusion" rows={3} value={state.exclusionText} onChange={(event) => update("exclusionText", event.target.value)} placeholder="例如：排除专利" />
            </Field>
          </div>
        </Section>

        {error ? <div className="form-error page-error" role="alert">{error}</div> : null}

        <div className="submit-bar">
          <div>
            <strong>解析并生成检索计划预览</strong>
            <span>只做规则解析与计划生成；不会调用任何学术来源。</span>
          </div>
          <button type="submit" className="btn btn-primary btn-lg" disabled={submitting} data-testid="submit-plan">
            {submitting ? "正在解析…" : "解析并生成预览"}
          </button>
        </div>
      </div>

      <div className="new-plan-side">
        <LiveSummary state={state} naturalText={naturalText} />
        <div className="flow-card">
          <h3>接下来会发生什么</h3>
          <ol>
            <li>生成计划预览：术语、条件、来源、检索式。</li>
            <li>你逐项核对，可改、可删、可关闭建议项。</li>
            <li>第二次确认后，才允许创建检索任务。</li>
          </ol>
          <p>Phase 1 连接器未启用，即使确认也只会生成 0 次外部请求的任务记录。</p>
        </div>
      </div>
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
