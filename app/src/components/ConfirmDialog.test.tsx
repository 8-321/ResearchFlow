import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";
import { makePlan } from "../test/fixtures";

describe("ConfirmDialog", () => {
  it("requires acknowledgement and shows the authorization boundary", async () => {
    const onConfirm = vi.fn();
    render(<ConfirmDialog plan={makePlan()} busy={false} error={null} onClose={() => {}} onConfirm={onConfirm} />);
    expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    expect(screen.getByText(/确认检索不等于授权下载全文、上传 PDF、写入 Zotero 或覆盖本地文件/)).toBeInTheDocument();
    const button = screen.getByTestId("confirm-run-button");
    expect(button).toBeDisabled();
    await userEvent.click(screen.getByTestId("ack-checkbox"));
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
