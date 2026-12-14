import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  AgentAbandonConfirm,
  ScopeChangeConfirm,
  UnsavedChangesDialog,
  VersionConflictDialog,
} from "~/components/agent/agent-setting-dialogs";

describe("UnsavedChangesDialog", () => {
  it("treats every dismissal as Stay and never proceeds on Escape", () => {
    const onLeave = vi.fn();
    const onStay = vi.fn();
    render(<UnsavedChangesDialog onLeave={onLeave} onStay={onStay} />);
    expect(screen.getByRole("button", { name: "Stay" })).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onStay).toHaveBeenCalledTimes(1);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("passes the don't-show-again choice to Leave", () => {
    const onLeave = vi.fn();
    render(<UnsavedChangesDialog onLeave={onLeave} onStay={() => {}} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Don't show again" }));
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    expect(onLeave).toHaveBeenCalledWith(true);
  });
});

describe("VersionConflictDialog", () => {
  it("offers both ways forward and cancels from the corner X", () => {
    const onOverwrite = vi.fn();
    const onCancel = vi.fn();
    render(<VersionConflictDialog open onOverwrite={onOverwrite} onNewDraft={() => {}} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: /Replace existing versions/ }));
    expect(onOverwrite).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe("AgentAbandonConfirm", () => {
  it("starts on Cancel, since the confirm discards work", () => {
    render(<AgentAbandonConfirm open agentName="Analyst" onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(screen.getByRole("dialog", { name: "Discard changes?" })).toBeInTheDocument();
  });
});

describe("ScopeChangeConfirm", () => {
  it("cannot be dismissed while a visibility save is in flight", () => {
    const onCancel = vi.fn();
    render(<ScopeChangeConfirm open saving onConfirm={() => {}} onCancel={onCancel} />);
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).not.toHaveBeenCalled();
  });
});
