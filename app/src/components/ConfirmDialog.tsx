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

function labels(values: string[], options: readonly { value: string; label: string }[]): string {
  return values.map((value) => options.find((option) => option.value === value)?.label ?? value).join("、");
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
          <h2 id="confirm-title">确认开始查找</h2>
          <p className="dialog-sub">只查论文的基本信息，不下载、不写入。</p>
        </header>

        <div className="dialog-scroll">
          <div className="confirm-grid">
            <div><span className="confirm-label">从哪找</span><strong data-testid="confirm-providers">{enabledProviders.length ? enabledProviders.length + " 个学术库" : "未选择"}</strong></div>
            <div><span className="confirm-label">什么时候</span><strong>{date.display ?? "不限"}</strong></div>
            <div><span className="confirm-label">要什么</span><strong>{labels(types, LITERATURE_OPTIONS) || "全部类型"}</strong></div>
            <div><span className="confirm-label">语言</span><strong>{labels(languages, LANGUAGE_OPTIONS) || "不限"}</strong></div>
            <div><span className="confirm-label">不要什么</span><strong>{plan.exclusion_criteria.length ? plan.exclusion_criteria.join("、") : "无"}</strong></div>
            <div><span className="confirm-label">第几版</span><strong>第 {plan.plan_revision} 版</strong></div>
          </div>

          <details className="dialog-details">
            <summary>查看 {plan.query_previews.length} 条搜索命令</summary>
            <ul className="confirm-queries">
              {plan.query_previews.map((preview) => (
                <li key={preview.provider}>
                  <span className="confirm-provider">{preview.provider}</span>
                  <code>{preview.query}</code>
                </li>
              ))}
            </ul>
          </details>

          <details className="dialog-details">
            <summary>查看确认后能做什么</summary>
            <ul className="auth-grant">{plan.authorization.grants.map((item) => <li key={item}>允许：{item}</li>)}</ul>
            <ul className="auth-deny">{plan.authorization.does_not_grant.map((item) => <li key={item}>不授权：{item}</li>)}</ul>
            <p className="auth-phase">{plan.authorization.phase1_note}</p>
          </details>

          <label className="ack-row">
            <input
              type="checkbox"
              checked={ack}
              onChange={(event) => setAck(event.target.checked)}
              data-testid="ack-checkbox"
              disabled={busy}
            />
            <span>
              我已核对来源、搜索词和限制条件，并知悉：<strong>确认检索不等于授权下载全文、上传 PDF、写入 Zotero 或覆盖本地文件。</strong>
            </span>
          </label>

          {error ? <p className="form-error" role="alert">{error}</p> : null}
        </div>

        <footer className="dialog-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>返回改一下</button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!ack || busy || enabledProviders.length === 0}
            onClick={onConfirm}
            data-testid="confirm-run-button"
          >
            {busy ? "正在确认…" : "确认，开始查找"}
          </button>
        </footer>
      </div>
    </div>
  );
}
