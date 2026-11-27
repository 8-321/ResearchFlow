import { useEffect, useRef, useState } from "react";
import type { Plan } from "../api/types";
import { LANGUAGE_OPTIONS, LITERATURE_OPTIONS } from "../lib/options";

interface ConfirmDialogProps {
  plan: Plan;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({ plan, busy, error, onClose, onConfirm }: ConfirmDialogProps) {
  const [ack, setAck] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const enabledProviders = plan.providers.filter((item) => item.enabled).map((item) => item.provider_name);
  const date = plan.scope.date_range ?? {};
  const types = plan.scope.publication_types?.selected ?? [];
  const languages = plan.scope.languages?.selected ?? [];
  const typeText = types.map((value: string) => LITERATURE_OPTIONS.find((option) => option.value === value)?.label ?? value).join("、") || "全部类型";
  const languageText = languages.map((value: string) => LANGUAGE_OPTIONS.find((option) => option.value === value)?.label ?? value).join("、") || "不限";

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        tabIndex={-1}
        ref={dialogRef}
        data-testid="confirm-dialog"
      >
        <header className="dialog-head">
          <span className="eyebrow">Final confirmation</span>
          <h2 id="confirm-title">确认检索计划与授权范围</h2>
          <p className="dialog-sub">这是第二次确认。确认后只会授权“元数据检索”，不会启动下载或写入。</p>
        </header>

        <div className="dialog-scroll">
          <div className="confirm-grid">
            <div>
              <span className="confirm-label">数据来源</span>
              <strong data-testid="confirm-providers">{enabledProviders.length ? enabledProviders.join("、") : "未选择来源"}</strong>
            </div>
            <div>
              <span className="confirm-label">时间范围</span>
              <strong>{date.display ?? "不限时间"}</strong>
            </div>
            <div>
              <span className="confirm-label">文献类型</span>
              <strong>{typeText}</strong>
            </div>
            <div>
              <span className="confirm-label">语言</span>
              <strong>{languageText}</strong>
            </div>
            <div>
              <span className="confirm-label">排除条件</span>
              <strong>{plan.exclusion_criteria.length ? plan.exclusion_criteria.join("、") : "无"}</strong>
            </div>
            <div>
              <span className="confirm-label">计划版本</span>
              <strong>revision {plan.plan_revision}</strong>
            </div>
          </div>

          <div className="confirm-block">
            <h3>实际查询式（按来源分别生成）</h3>
            <ul className="confirm-queries">
              {plan.query_previews.map((preview) => (
                <li key={preview.provider}>
                  <span className="confirm-provider">{preview.provider}</span>
                  <code>{preview.query}</code>
                </li>
              ))}
            </ul>
          </div>

          <div className="authorization-box">
            <h3>本次确认授权什么</h3>
            <ul className="auth-grant">
              {plan.authorization.grants.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <h3>不授权什么</h3>
            <ul className="auth-deny">
              {plan.authorization.does_not_grant.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <p className="auth-note">{plan.authorization.scope_note}</p>
            <p className="auth-phase">{plan.authorization.phase1_note}</p>
          </div>

          <label className="ack-row">
            <input
              type="checkbox"
              checked={ack}
              onChange={(event) => setAck(event.target.checked)}
              data-testid="ack-checkbox"
              disabled={busy}
            />
            <span>
              我已核对来源、查询式与限制条件，并知悉：<strong>确认检索不等于授权下载全文、上传 PDF、写入 Zotero 或覆盖本地文件。</strong>
            </span>
          </label>

          {error ? <p className="form-error" role="alert">{error}</p> : null}
        </div>

        <footer className="dialog-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>返回修改</button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!ack || busy || enabledProviders.length === 0}
            onClick={onConfirm}
            data-testid="confirm-run-button"
          >
            {busy ? "正在确认…" : "确认并开始检索"}
          </button>
        </footer>
      </div>
    </div>
  );
}
