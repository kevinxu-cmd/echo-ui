/**
 * The fork dialog focuses "Start a new draft" once, when it opens.
 *
 * Its callers pass `onCancel` as an inline arrow, a new function on each
 * parent render. The dialog used to re-run its open effect on every such
 * render and pull focus back to the first choice, away from wherever the
 * reader had moved it.
 */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AgentForkDialog } from "~/components/agent/agent-fork-dialog";

async function flushFrame() {
  await act(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}

function renderDialog(onCancel: () => void) {
  return (
    <AgentForkDialog
      open
      agentName="Analyst"
      onStartNew={() => {}}
      onViewOriginal={() => {}}
      onCancel={onCancel}
    />
  );
}

describe("AgentForkDialog", () => {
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
