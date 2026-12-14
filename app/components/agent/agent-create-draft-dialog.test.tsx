/**
 * The create-draft dialog focuses Create draft once, when it opens.
 *
 * Its callers pass `onCancel` as an inline arrow, a new function on each
 * parent render. The dialog used to re-run its open effect on every such
 * render and pull focus back to Create draft, away from wherever the reader
 * had moved it.
 */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AgentCreateDraftDialog } from "~/components/agent/agent-create-draft-dialog";

async function flushFrame() {
  await act(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}

describe("AgentCreateDraftDialog", () => {
  it("focuses Create draft on open and leaves focus alone when the parent re-renders", async () => {
    const { rerender } = render(
      <AgentCreateDraftDialog open agentName="Analyst" onCreate={() => {}} onCancel={() => {}} />,
    );
    await flushFrame();
    expect(screen.getByRole("button", { name: "Create draft" })).toHaveFocus();

    const cancel = screen.getByText("Cancel", { selector: "button" });
    act(() => cancel.focus());
    rerender(
      <AgentCreateDraftDialog open agentName="Analyst" onCreate={() => {}} onCancel={() => {}} />,
    );
    await flushFrame();

    expect(cancel).toHaveFocus();
  });

  it("calls the latest onCancel on Escape", async () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(
      <AgentCreateDraftDialog open agentName="Analyst" onCreate={() => {}} onCancel={first} />,
    );
    rerender(
      <AgentCreateDraftDialog open agentName="Analyst" onCreate={() => {}} onCancel={latest} />,
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(latest).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
