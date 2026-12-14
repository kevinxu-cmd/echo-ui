/**
 * The workflow fork dialog focuses "Start a new draft" once, when it opens,
 * however often its parent re-renders with a new `onCancel`. It mirrors
 * `AgentForkDialog`, which used to pull focus back to the first choice on
 * every parent render.
 */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WorkflowForkDialog } from "~/components/workflow/workflow-fork-dialog";

async function flushFrame() {
  await act(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}

function renderDialog(onCancel: () => void) {
  return (
    <WorkflowForkDialog
      open
      workflowName="Intake"
      onStartNew={() => {}}
      onViewOriginal={() => {}}
      onCancel={onCancel}
    />
  );
}

describe("WorkflowForkDialog", () => {
  it("focuses the first choice on open and leaves focus alone when the parent re-renders", async () => {
    const { rerender } = render(renderDialog(() => {}));
    await flushFrame();
    expect(screen.getByRole("button", { name: /Start a new draft/ })).toHaveFocus();

    const review = screen.getByRole("button", { name: /Review the draft version first/ });
    act(() => review.focus());
    rerender(renderDialog(() => {}));
    await flushFrame();

    expect(review).toHaveFocus();
  });

  it("calls the latest onCancel on Escape", () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(renderDialog(first));
    rerender(renderDialog(latest));

    fireEvent.keyDown(document, { key: "Escape" });
    expect(latest).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
