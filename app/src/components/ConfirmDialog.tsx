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
          <h2 id="confirm-title">确认检索计划</h2>
          <p className="dialog-sub">确认后只执行元数据检索，不下载、不写入。</p>
        </header>

        <div className="dialog-scroll">
          <div className="confirm-grid">
            <div><span className="confirm-label">来源</span><strong data-testid="confirm-providers">{enabledProviders.length ? enabledProviders.join("、") : "未选择"}</strong></div>
            <div><span className="confirm-label">时间</span><strong>{date.display ?? "不限"}</strong></div>
            <div><span className="confirm-label">类型</span><strong>{labels(types, LITERATURE_OPTIONS) || "全部类型"}</strong></div>
            <div><span className="confirm-label">语言</span><strong>{labels(languages, LANGUAGE_OPTIONS) || "不限"}</strong></div>
            <div><span className="confirm-label">排除</span><strong>{plan.exclusion_criteria.length ? plan.exclusion_criteria.join("、") : "无"}</strong></div>
            <div><span className="confirm-label">版本</span><strong>rev {plan.plan_revision}</strong></div>
          </div>

          <details className="dialog-details">
            <summary>查看 {plan.query_previews.length} 条查询式</summary>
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
            <summary>查看授权范围</summary>
            <p className="auth-summary">{plan.authorization.scope_note}</p>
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
