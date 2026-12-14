import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { CanvasGraph } from "./canvas-model";
import { WorkflowSpine } from "./workflow-spine";
import { buildWorkflowSpine } from "./workflow-spine-model";

/** trigger -> seed -> (news | fin) -> compose -> checkpoint */
const GRAPH: CanvasGraph = {
  triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
  agents: [
    { id: "seed", x: 0, y: 0 },
    { id: "news", x: 0, y: 0 },
    { id: "fin", x: 0, y: 0 },
    { id: "compose", x: 0, y: 0 },
  ],
  humans: [{ id: "signoff", x: 0, y: 0 }],
  edges: [
    { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "seed" },
    { id: "e2", fromKind: "agent", fromId: "seed", toKind: "agent", toId: "news" },
    { id: "e3", fromKind: "agent", fromId: "seed", toKind: "agent", toId: "fin" },
    { id: "e4", fromKind: "agent", fromId: "news", toKind: "agent", toId: "compose" },
    { id: "e5", fromKind: "agent", fromId: "fin", toKind: "agent", toId: "compose" },
    { id: "e6", fromKind: "agent", fromId: "compose", toKind: "human", toId: "signoff" },
  ],
};

const ENTRIES = buildWorkflowSpine(GRAPH, { labels: { news: "News", fin: "Financials" } });

describe("WorkflowSpine", () => {
  it("collapses and re-expands a folder, hiding only its children", async () => {
    const user = userEvent.setup();
    render(<WorkflowSpine entries={ENTRIES} onSelectNode={vi.fn()} />);

    const folder = screen.getByRole("treeitem", { expanded: true });
    await user.click(folder);

    expect(screen.queryByText("News")).not.toBeInTheDocument();
    expect(screen.queryByText("Financials")).not.toBeInTheDocument();
    // Siblings outside the folder survive.
    expect(screen.getByText("Checkpoint")).toBeInTheDocument();
    expect(screen.getByRole("treeitem", { expanded: false })).toBeInTheDocument();

    await user.click(screen.getByRole("treeitem", { expanded: false }));
    expect(screen.getByText("News")).toBeInTheDocument();
  });

  it("reports the graph node id and kind on select", async () => {
    const onSelectNode = vi.fn();
    const user = userEvent.setup();
    render(<WorkflowSpine entries={ENTRIES} onSelectNode={onSelectNode} />);

    await user.click(screen.getByText("News"));
    expect(onSelectNode).toHaveBeenCalledWith("news", "agent");

    await user.click(screen.getByText("Checkpoint"));
    expect(onSelectNode).toHaveBeenCalledWith("signoff", "human");
  });

  it("badges a loop node with its execution count", async () => {
    const user = userEvent.setup();
    const looped = buildWorkflowSpine(GRAPH, {
      labels: { news: "News" },
      iterationsByNode: { news: 8, fin: 1 },
    });
    render(<WorkflowSpine entries={looped} onSelectNode={vi.fn()} />);

    await user.hover(screen.getByText("8×"));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("8 executions");
    // A single execution is not a loop and must not be badged.
    expect(screen.queryByText("1×")).not.toBeInTheDocument();
  });

  it("explains itself when the graph is empty", () => {
    render(<WorkflowSpine entries={[]} onSelectNode={vi.fn()} />);
    expect(screen.queryByRole("tree")).not.toBeInTheDocument();
  });
});
