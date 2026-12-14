import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DelistConfirmDialog } from "./delist-confirm-dialog";

describe("DelistConfirmDialog", () => {
  it("starts on Cancel, so a stray Enter keeps the listing", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<DelistConfirmDialog name="Support Triage" noun="agent" onConfirm={onConfirm} onCancel={onCancel} />);
    await screen.findByRole("dialog");
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus());
    await user.keyboard("{Enter}");
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
