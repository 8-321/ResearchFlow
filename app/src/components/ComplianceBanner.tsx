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
        <span className="compliance-badge">{blocking.length ? "P0 / 安全" : "P1 / 注意"}</span>
        <p>{blocking.length ? "检测到 Sci-Hub 插件，本工具不会调用。" : "检测到 Zotero 注入或 8765 服务，本阶段不接入。"}</p>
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
