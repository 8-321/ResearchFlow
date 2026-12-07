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

function providerLabel(values: string[]): string {
  if (values.length === 0) return "未选择";
  const defaults = values.length === 2 && values.includes("OpenAlex") && values.includes("Crossref");
  if (defaults) return "自动选择（推荐）";
  if (values.length >= 2) return "已选 " + values.length + " 个学术库";
  return values[0] + "（学术库）";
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
        <span className="eyebrow">系统理解为 / System reading</span>
        <h2>我理解你要找</h2>
        <p className="summary-topic">{state.topic.trim() || "待填写研究主题"}</p>
      </div>

      <dl className="summary-list">
        <div>
          <dt>要找什么</dt>
          <dd className={state.literatureTypes.length ? "" : "is-unrestricted"}>{typeLabel(state.literatureTypes)}</dd>
        </div>
        <div>
          <dt>什么时候</dt>
          <dd className={state.dateMode === "unrestricted" ? "is-unrestricted" : ""}>{datePreview(state)}</dd>
        </div>
        <div>
          <dt>语言</dt>
          <dd className={state.languages.length ? "" : "is-unrestricted"}>{languageLabel(state.languages)}</dd>
        </div>
        <div>
          <dt>从哪里找</dt>
          <dd>{providerLabel(state.providers)}</dd>
        </div>
        <div>
          <dt>额外要求</dt>
          <dd className={otherLimits(state) === "不限" ? "is-unrestricted" : ""}>{otherLimits(state)}</dd>
        </div>
      </dl>

      <p className="summary-note">
        <strong>没填 = 不限，不会偷偷排除。</strong>
        <span className="summary-note-sub">未填写 = 不限，不构成排除。</span>
      </p>

      {hints.length > 0 ? (
        <div className="summary-hint" data-testid="natural-hints">
          <strong>我听到你说：{hints.join("、")}</strong>
          <span>会参考你的原话；最后仍以你点选的为准。</span>
        </div>
      ) : null}
    </aside>
  );
}
