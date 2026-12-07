import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LiveSummary } from "./LiveSummary";
import { initialFormState } from "../lib/form";

describe("LiveSummary", () => {
  it("shows unspecified filters as unrestricted, never excluded", () => {
    render(<LiveSummary state={initialFormState()} naturalText="" />);
    expect(screen.getByText("全部类型")).toBeInTheDocument();
    expect(screen.getAllByText("不限").length).toBeGreaterThan(0);
    expect(screen.getByText(/未填写 = 不限，不构成排除/)).toBeInTheDocument();
    expect(screen.queryByText("近五年")).not.toBeInTheDocument();
  });

  it("surfaces natural-language hints without silently applying them", () => {
    render(<LiveSummary state={initialFormState()} naturalText="找近五年的英文综述" />);
    expect(screen.getByTestId("natural-hints")).toHaveTextContent("时间范围");
    expect(screen.getByTestId("natural-hints")).toHaveTextContent("会参考你的原话");
  });
});
