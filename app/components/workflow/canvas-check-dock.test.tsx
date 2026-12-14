import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { WorkflowCheckDock } from "./canvas-check-dock";

function renderDock(over: Partial<Parameters<typeof WorkflowCheckDock>[0]> = {}) {
  const props = {
    onCheck: vi.fn(),
    checkBusy: false,
    ...over,
  };
  const view = render(<WorkflowCheckDock {...props} />);
  return { props, view };
}

describe("WorkflowCheckDock", () => {
  it("runs the check on click", async () => {
    const user = userEvent.setup();
    const { props } = renderDock();
    await user.click(screen.getByRole("button", { name: "Check workflow" }));
    expect(props.onCheck).toHaveBeenCalledTimes(1);
  });

  it("locks the check button while checking", () => {
    renderDock({ checkBusy: true });
    expect(screen.getByRole("button", { name: "Check workflow" })).toBeDisabled();
  });
});
