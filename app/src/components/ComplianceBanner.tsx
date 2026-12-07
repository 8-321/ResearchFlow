import { useState } from "react";
import type { Preflight } from "../api/types";

export function ComplianceBanner({ preflight }: { preflight: Preflight | null }) {
  const [open, setOpen] = useState(false);
  if (!preflight) return null;
  const blocking = preflight.items.filter((item) => item.severity === "p0");
  const warnings = preflight.items.filter((item) => item.severity === "p1");
  if (blocking.length === 0 && warnings.length === 0) return null;

  return (
    <div className={"compliance " + (blocking.length ? "is-blocking" : "is-warning")} role="status">
      <div className="compliance-main">
        <span className="compliance-badge">{blocking.length ? "安全提示" : "友情提示"}</span>
        <p>{blocking.length ? "发现一个下载插件，本工具不会用它。" : "发现文献管理工具，本测试版不会连接。"}</p>
        <button type="button" className="link-button" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
          {open ? "收起" : "详情"}
        </button>
      </div>
      {open ? (
        <ul className="compliance-list">
          {[...blocking, ...warnings].map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong>
              <span>{item.detail}</span>
              <em>{item.action}</em>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
