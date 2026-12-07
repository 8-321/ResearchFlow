import { LANGUAGE_OPTIONS, LITERATURE_OPTIONS } from "../lib/options";
import { datePreview, detectNaturalHints, type FormState } from "../lib/form";

function typeLabel(values: string[]): string {
  if (values.length === 0) return "全部类型";
  return values
    .map((value) => LITERATURE_OPTIONS.find((option) => option.value === value)?.label ?? value)
    .join("、");
}

function languageLabel(values: string[]): string {
  if (values.length === 0) return "不限";
  return values.map((value) => LANGUAGE_OPTIONS.find((option) => option.value === value)?.label ?? value).join("、");
}

function otherLimits(state: FormState): string {
  const items: string[] = [];
  if (state.venue.trim()) items.push(state.venue.trim());
  if (state.authors.trim()) items.push(state.authors.trim());
  if (state.metricsMode === "enabled") items.push(state.metricsScheme + " " + (state.metricsValue || "未填阈值"));
  return items.length ? items.join(" · ") : "不限";
}

export function LiveSummary({ state, naturalText }: { state: FormState; naturalText: string }) {
  const hints = detectNaturalHints(naturalText).filter((hint) => {
    if (hint === "时间范围") return state.dateMode === "unrestricted";
    if (hint === "语言") return state.languages.length === 0;
    if (hint === "文献类型") return state.literatureTypes.length === 0;
    return true;
  });

  return (
    <aside className="live-summary" aria-label="当前条件摘要">
      <div className="summary-head">
        <span className="eyebrow">System reading</span>
        <h2>系统理解为</h2>
        <p className="summary-topic">{state.topic.trim() || "待填写研究主题"}</p>
      </div>

      <dl className="summary-list">
        <div>
          <dt>类型</dt>
          <dd className={state.literatureTypes.length ? "" : "is-unrestricted"}>{typeLabel(state.literatureTypes)}</dd>
        </div>
        <div>
          <dt>时间</dt>
          <dd className={state.dateMode === "unrestricted" ? "is-unrestricted" : ""}>{datePreview(state)}</dd>
        </div>
        <div>
          <dt>语言</dt>
          <dd className={state.languages.length ? "" : "is-unrestricted"}>{languageLabel(state.languages)}</dd>
        </div>
        <div>
          <dt>来源</dt>
          <dd>{state.providers.length ? state.providers.join("、") : "未选择"}</dd>
        </div>
        <div>
          <dt>其他限制</dt>
          <dd className={otherLimits(state) === "不限" ? "is-unrestricted" : ""}>{otherLimits(state)}</dd>
        </div>
      </dl>

      <p className="summary-note"><strong>未填写 = 不限，不构成排除。</strong></p>

      {hints.length > 0 ? (
        <div className="summary-hint" data-testid="natural-hints">
          <strong>检测到：{hints.join("、")}</strong>
          <span>解析时会识别；需要精确控制请用左侧条件。</span>
        </div>
      ) : null}
    </aside>
  );
}
