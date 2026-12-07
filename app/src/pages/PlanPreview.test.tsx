import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PreviewView } from "./PlanPreview";
import { makePlan } from "../test/fixtures";

function renderPreview(overrides: Partial<ComponentProps<typeof PreviewView>> = {}) {
  const handlers = {
    onBack: vi.fn(),
    onDismissNotice: vi.fn(),
    onMutate: vi.fn(),
    onOpenDialog: vi.fn(),
    onCancel: vi.fn(),
    onSaveTemplate: vi.fn(),
    onStartRun: vi.fn(),
    onEdit: vi.fn()
  };
  render(
    <PreviewView
      plan={makePlan()}
      busy={false}
      notice={null}
      error={null}
      invalidatedFrom={null}
      run={null}
      {...handlers}
      {...overrides}
    />
  );
  return handlers;
}

describe("PlanPreview", () => {
  it("labels every query as not executed and shows unrestricted defaults", () => {
    renderPreview();
    expect(screen.getAllByText("未执行").length).toBeGreaterThan(0);
    expect(screen.getByText(/未指定语言时不得默认只检索英文/)).toBeInTheDocument();
    expect(screen.getAllByText("默认 / 不限").length).toBeGreaterThan(0);
  });

  it("separates suggested conditions and offers per-item defaults", () => {
    renderPreview();
    expect(screen.getByText("可以再加，但还没启用")).toBeInTheDocument();
    expect(screen.getByText(/你点了才会生效/)).toBeInTheDocument();
    expect(screen.getByText("恢复默认")).toBeInTheDocument();
  });

  it("shows the invalidation banner after a restrictive edit", () => {
    renderPreview({ invalidatedFrom: 1 });
    expect(screen.getByTestId("invalidated-banner")).toHaveTextContent("原确认已失效");
  });

  it("routes term toggles through the mutation handler", async () => {
    const handlers = renderPreview();
    const toggle = screen.getAllByLabelText(/启用或关闭|启用/)[0];
    await userEvent.click(toggle);
    expect(handlers.onMutate).toHaveBeenCalled();
  });

  it("opens the final confirmation instead of running a search", async () => {
    const handlers = renderPreview();
    await userEvent.click(screen.getByTestId("open-confirm"));
    expect(handlers.onOpenDialog).toHaveBeenCalledTimes(1);
    expect(handlers.onStartRun).not.toHaveBeenCalled();
  });
});
