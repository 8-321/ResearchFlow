import type { Template } from "../api/types";

interface TemplateCardsProps {
  templates: Template[];
  activeId: string | null;
  onPick: (template: Template) => void;
}

export function TemplateCards({ templates, activeId, onPick }: TemplateCardsProps) {
  return (
    <div className="template-strip" role="group" aria-label="提示词模板">
      {templates.map((template) => (
        <button
          key={template.id}
          type="button"
          className={"template-card" + (activeId === template.id ? " is-active" : "")}
          onClick={() => onPick(template)}
        >
          <span className="template-title">{template.title}</span>
          <span className="template-desc">{template.description}</span>
        </button>
      ))}
    </div>
  );
}
