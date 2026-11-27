import { LANGUAGE_OPTIONS, LITERATURE_OPTIONS, PURPOSE_OPTIONS } from "../lib/options";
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
        <span className="eyebrow">当前理解 / Live brief</span>
        <h2>{state.topic.trim() || "待填写研究主题"}</h2>
        {state.object.trim() ? <p className="summary-object">研究对象：{state.object.trim()}</p> : null}
      </div>

      <dl className="summary-list">
        <div>
          <dt>文献类型</dt>
          <dd className={state.literatureTypes.length ? "" : "is-unrestricted"}>{typeLabel(state.literatureTypes)}</dd>
        </div>
        <div>
          <dt>发表时间</dt>
          <dd className={state.dateMode === "unrestricted" ? "is-unrestricted" : ""}>{datePreview(state)}</dd>
        </div>
        <div>
          <dt>语言</dt>
          <dd className={state.languages.length ? "" : "is-unrestricted"}>{languageLabel(state.languages)}</dd>
        </div>
        <div>
          <dt>期刊</dt>
          <dd className={state.venue.trim() ? "" : "is-unrestricted"}>{state.venue.trim() || "不限"}</dd>
        </div>
        <div>
          <dt>期刊指标</dt>
          <dd className={state.metricsMode === "enabled" ? "" : "is-unrestricted"}>
            {state.metricsMode === "enabled"
              ? state.metricsScheme + " " + (state.metricsValue || "未填阈值") + "（" + (state.metricsYear || "未填年份") + "）"
              : "不启用"}
          </dd>
        </div>
        <div>
          <dt>作者 / 团队</dt>
          <dd className={state.authors.trim() ? "" : "is-unrestricted"}>{state.authors.trim() || "不限"}</dd>
        </div>
        <div>
          <dt>数据来源</dt>
          <dd>{state.providers.length ? state.providers.join("、") : "未选择"}</dd>
        </div>
        <div>
          <dt>检索目的</dt>
          <dd>{PURPOSE_OPTIONS.find((option) => option.value === state.purpose)?.label ?? state.purpose}</dd>
        </div>
      </dl>

      <div className="summary-note">
        <strong>未填写 = 不限，不构成排除。</strong>
        <span>系统不会自动补“近五年”“英文”“JCR Q1”等限制。</span>
      </div>

      {hints.length > 0 ? (
        <div className="summary-hint" data-testid="natural-hints">
          <strong>自然语言中检测到：{hints.join("、")}</strong>
          <span>解析时会识别这些表述；如需精确控制，请同时使用左侧表单。</span>
        </div>
      ) : null}

      <div className="summary-block">
        <h3>这一步不会发生什么</h3>
        <ul>
          <li>不调用 OpenAlex / Crossref / Semantic Scholar / CORE。</li>
          <li>不下载 PDF，不读取本地论文。</li>
          <li>不写入 Zotero，不修改任何文件。</li>
        </ul>
      </div>
    </aside>
  );
}
