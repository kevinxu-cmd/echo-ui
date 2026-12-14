// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";

import { PrioritySidebar } from "./priority-sidebar";
import {
  getPrioritySnapshot,
  openPriority,
  resetPriority,
  setPriorityPayload,
} from "~/lib/priority-store";
import type { PriorityItem } from "~/lib/priority-types";

function runItem(id: string, title = "Support Escalation"): PriorityItem {
  return {
    id,
    group: "workflow",
    kind: "waiting",
    title,
    href: `/workflow-library/wf-1?run=${id}`,
    at: Date.now() - 60_000,
    runId: id,
  };
}

function chatItem(id: string, title = "Drifting Chat"): PriorityItem {
  return {
    id,
    group: "chats",
    kind: "severeDrift",
    title,
    href: `/logs/${id}`,
    at: Date.now() - 60_000,
  };
}

function seed(items: PriorityItem[]): void {
  setPriorityPayload({ items, workflowStatuses: {} });
}

function renderSidebar() {
  return render(
    <MemoryRouter>
      <PrioritySidebar />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  resetPriority();
  window.localStorage.clear();
});

describe("PrioritySidebar", () => {
  it("shows the empty state when nothing needs attention", () => {
    renderSidebar();
    expect(screen.getByText("Nothing needs attention")).toBeInTheDocument();
  });

  it("groups items by type with a count per group", () => {
    seed([runItem("run:r1"), runItem("run:r2"), chatItem("chat:c1")]);
    renderSidebar();
    expect(screen.getByRole("button", { name: /workflow/i })).toHaveTextContent("2");
    expect(screen.getByRole("button", { name: /chats/i })).toHaveTextContent("1");
  });

  it("collapses a group when its row is clicked", async () => {
    const user = userEvent.setup();
    seed([runItem("run:r1", "Support Escalation")]);
    renderSidebar();
    expect(screen.getByText("Support Escalation")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /workflow/i }));
    expect(screen.queryByText("Support Escalation")).not.toBeInTheDocument();
  });

  it("caps a group at five rows until Show more reveals the rest", async () => {
    const user = userEvent.setup();
    seed(Array.from({ length: 7 }, (_, i) => runItem(`run:r${i}`)));
    renderSidebar();
    expect(screen.getAllByRole("link")).toHaveLength(5);
    await user.click(screen.getByRole("button", { name: /show more/i }));
    expect(screen.getAllByRole("link")).toHaveLength(7);
  });

  it("closes Priority when a row is clicked so the destination shows its own panel", async () => {
    const user = userEvent.setup();
    seed([runItem("run:r1", "Support Escalation")]);
    openPriority();
    renderSidebar();
    await user.click(screen.getByRole("link", { name: /Support Escalation/i }));
    expect(getPrioritySnapshot().open).toBe(false);
  });
});
