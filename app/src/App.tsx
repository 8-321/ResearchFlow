import { useEffect, useState } from "react";
import { api } from "./api/client";
import type { Health, Preflight, Template } from "./api/types";
import { ComplianceBanner } from "./components/ComplianceBanner";
import { NewPlan } from "./pages/NewPlan";
import { PlanPreview } from "./pages/PlanPreview";

type Route = { name: "new" } | { name: "plan"; id: string };

function readRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, "");
  if (hash.startsWith("plans/")) {
    const id = hash.slice("plans/".length).trim();
    if (id) return { name: "plan", id };
  }
  return { name: "new" };
}

export default function App() {
  const [route, setRoute] = useState<Route>(readRoute);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [preflight, setPreflight] = useState<Preflight | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [templateError, setTemplateError] = useState(false);

  useEffect(() => {
    function onHash() { setRoute(readRoute()); }
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    api.templates()
      .then((data) => setTemplates(data.templates))
      .catch(() => setTemplateError(true));
    api.preflight().then(setPreflight).catch(() => setPreflight(null));
    api.health().then(setHealth).catch(() => setHealth(null));
  }, []);

  function goNew() { window.location.hash = "#/new"; }
  function goPlan(id: string) { window.location.hash = "#/plans/" + id; }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">RF</span>
          <strong>ResearchFlow</strong>
          <span className="brand-sub">Preview</span>
        </div>
        <nav className="topbar-nav" aria-label="主导航">
          <button type="button" className={route.name === "new" ? "nav-link is-active" : "nav-link"} onClick={goNew}>开始查找</button>
        </nav>
        <div className="topbar-meta">
          <span className="phase-badge">测试版</span>
          <span className={"api-status " + (health ? "is-ok" : "is-down")} title={health ? "服务正常 · 测试版不联网" : "服务未连接"}>
            <span className="api-dot" aria-hidden="true" />
            {health ? "服务正常" : "服务未连接"}
          </span>
        </div>
      </header>

      <ComplianceBanner preflight={preflight} />

      {templateError ? (
        <div className="banner banner-warn global-banner">
          <span>模板没加载出来；先确认本机服务已经启动。</span>
        </div>
      ) : null}

      <main className="page">
        {route.name === "plan" ? (
          <PlanPreview planId={route.id} onBack={goNew} />
        ) : (
          <NewPlan templates={templates} onCreated={goPlan} />
        )}
      </main>

      <footer className="footer">
        <span>ResearchFlow · 只在你电脑上运行 · 不下载、不碰你的文件</span>
      </footer>
    </div>
  );
}
