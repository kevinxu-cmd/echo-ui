/**
 * The workflow create-draft dialog focuses Create draft once, when it opens,
 * however often its parent re-renders with a new `onCancel`. It matches
 * `AgentCreateDraftDialog`, which used to pull focus back to Create draft on
 * every parent render.
 */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WorkflowCreateDraftDialog } from "~/components/workflow/workflow-create-draft-dialog";

async function flushFrame() {
  await act(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}

describe("WorkflowCreateDraftDialog", () => {
  it("focuses Create draft on open and leaves focus alone when the parent re-renders", async () => {
    const { rerender } = render(
      <WorkflowCreateDraftDialog open workflowName="Intake" onCreate={() => {}} onCancel={() => {}} />,
    );
    await flushFrame();
    expect(screen.getByRole("button", { name: "Create draft" })).toHaveFocus();

    const cancel = screen.getByText("Cancel", { selector: "button" });
    act(() => cancel.focus());
    rerender(
      <WorkflowCreateDraftDialog open workflowName="Intake" onCreate={() => {}} onCancel={() => {}} />,
    );
    await flushFrame();

    expect(cancel).toHaveFocus();
  });

  it("calls the latest onCancel on Escape", () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(
      <WorkflowCreateDraftDialog open workflowName="Intake" onCreate={() => {}} onCancel={first} />,
    );
    rerender(
      <WorkflowCreateDraftDialog open workflowName="Intake" onCreate={() => {}} onCancel={latest} />,
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(latest).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
