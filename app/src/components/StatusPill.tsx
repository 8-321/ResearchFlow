import { STATUS_LABELS } from "../lib/options";

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={"status-pill status-" + status} data-testid="status-pill">
      <span className="status-dot" aria-hidden="true" />
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}
