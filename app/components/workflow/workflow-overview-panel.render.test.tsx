// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { WorkflowOverviewPanel, type WorkflowOverviewPanelProps } from "./workflow-overview-panel";

function props(readOnly: boolean): WorkflowOverviewPanelProps {
  return {
    identity: {
      name: "Refund triage",
      onNameChange: vi.fn(),
      description: "Sorts refund requests",
      onDescriptionChange: vi.fn(),
      readOnly,
      placeholder: "Untitled workflow",
      iconName: "bot",
      iconColor: "blue",
      onIconChange: vi.fn(),
      onIconColorChange: vi.fn(),
    },
    sharing: { visibility: "personal", selectedTeamIds: [], membershipTeams: [], isOrgAdmin: false },
    endpoint: { runsUrl: null, webhookUrl: null, hasWebhookToken: false },
    start: { primary: null, unconfigured: null, active: false, onOpenTrigger: vi.fn(), onAddTrigger: vi.fn() },
    lastRun: { run: null, onViewTrace: null },
    nodes: { items: [], visuals: () => ({ title: "", subtitle: "", icon: null }), onFocusNode: vi.fn() },
    tools: [],
  };
}

const RING = "focus-visible:shadow-[var(--shadow-focus)]";

describe("WorkflowOverviewPanel identity fields", () => {
  it("draws a keyboard focus ring on read-only name and description, which show no caret", async () => {
    const user = userEvent.setup();
    render(<WorkflowOverviewPanel {...props(true)} />);
    const name = screen.getByRole("textbox", { name: "Workflow name" });
    const description = screen.getByRole("textbox", { name: "Workflow description" });

    name.focus();
    expect(name).toHaveFocus();
    expect(name).toHaveClass(RING);
    await user.tab();
    expect(description).toHaveFocus();
    expect(description).toHaveClass(RING);
  });

  it("leaves editable fields to the caret", () => {
    render(<WorkflowOverviewPanel {...props(false)} />);
    expect(screen.getByRole("textbox", { name: "Workflow name" })).not.toHaveClass(RING);
    expect(screen.getByRole("textbox", { name: "Workflow description" })).not.toHaveClass(RING);
  });
});
