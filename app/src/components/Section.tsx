import type { ReactNode } from "react";

interface SectionProps {
  index: string;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
  id?: string;
  tone?: "default" | "warn";
}

export function Section({ index, title, lead, children, id, tone = "default" }: SectionProps) {
  return (
    <section className={"section" + (tone === "warn" ? " section-warn" : "")} id={id}>
      <header className="section-head">
        <span className="section-index" aria-hidden="true">{index}</span>
        <div>
          <h2>{title}</h2>
          {lead ? <div className="section-lead">{lead}</div> : null}
        </div>
      </header>
      <div className="section-body">{children}</div>
    </section>
  );
}
