import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { clearPanelLayoutForTests } from "~/lib/panel-layout-store";

import { WorkflowEditorPanel } from "./editor-panel";

function renderPanel(props: Partial<Parameters<typeof WorkflowEditorPanel>[0]> = {}) {
  const utils = render(
    <WorkflowEditorPanel
      open
      onCollapse={() => {}}
      headerActions={null}
      inspector={null}
      onBackToOverview={() => {}}
      overview={<p>Workflow overview body</p>}
      {...props}
    />,
  );
  return { ...utils, aside: utils.container.querySelector("aside") as HTMLElement };
}

describe("WorkflowEditorPanel", () => {
  beforeEach(() => clearPanelLayoutForTests());

  it("leaves the tab order when closed, without unmounting", () => {
    const { aside } = renderPanel({ open: false });
    expect(aside).toHaveAttribute("inert");
    expect(screen.getByText("Workflow overview body")).toBeInTheDocument();
  });

  it("collapses when the chevron is clicked", () => {
    const onCollapse = vi.fn();
    renderPanel({ onCollapse });
    fireEvent.click(screen.getByLabelText("Collapse workflow panel"));
    expect(onCollapse).toHaveBeenCalledTimes(1);
  });

  it("swaps the overview for an inspector, with a way back", () => {
    const onBackToOverview = vi.fn();
    renderPanel({
      onBackToOverview,
      inspector: { title: "Researcher", kindLabel: "Agent", content: <p>Inspector body</p> },
    });
    expect(screen.getByText("Inspector body")).toBeInTheDocument();
    expect(screen.queryByText("Workflow overview body")).toBeNull();
    fireEvent.click(screen.getByText("Workflow overview"));
    expect(onBackToOverview).toHaveBeenCalledTimes(1);
  });

  // jsdom drops `min(...)` widths, so the separator's value stands in for the rendered width.
  it("resizes from its left edge with the arrow keys, never below 260px, and shares the width", () => {
    const { unmount } = renderPanel();
    const handle = () => screen.getByRole("separator", { name: "Resize workflow panel" });
    expect(handle()).toHaveAttribute("aria-valuenow", "336");

    fireEvent.keyDown(handle(), { key: "ArrowLeft" });
    fireEvent.keyDown(handle(), { key: "ArrowLeft" });
    expect(handle()).toHaveAttribute("aria-valuenow", "368");

    unmount();
    renderPanel();
    expect(handle()).toHaveAttribute("aria-valuenow", "368");
    for (let i = 0; i < 4; i += 1) fireEvent.keyDown(handle(), { key: "ArrowRight" });
    expect(handle()).toHaveAttribute("aria-valuenow", "304");
    for (let i = 0; i < 20; i += 1) fireEvent.keyDown(handle(), { key: "ArrowRight" });
    expect(handle()).toHaveAttribute("aria-valuenow", "260");
  });
});
