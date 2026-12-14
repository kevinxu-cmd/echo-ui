import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { WorkflowCanvas, WorkflowGraphView } from "~/components/workflow/canvas";
import { useWorkflowCanvasReducer } from "~/components/workflow/canvas-state";
import { useWorkflowGraphActions } from "~/components/workflow/use-workflow-graph-actions";
import { PublishedGraph } from "~/components/workflow/published/published-graph";
import type { CanvasGraph } from "~/components/workflow/canvas-model";

/** trigger -> seed -> (news | checkpoint): one of every node kind. */
const GRAPH: CanvasGraph = {
  triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
  agents: [
    { id: "seed", x: 240, y: 0, libraryName: "Seed" },
    { id: "news", x: 480, y: -80, libraryName: "News" },
  ],
  humans: [{ id: "h1", x: 480, y: 80 }],
  edges: [
    { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "seed" },
    { id: "e2", fromKind: "agent", fromId: "seed", toKind: "agent", toId: "news" },
    { id: "e3", fromKind: "agent", fromId: "seed", toKind: "human", toId: "h1" },
  ],
};
const NODE_COUNT = 4;

/** Every node's own chevron, whichever way it currently points. */
function nodeToggles(): HTMLElement[] {
  return screen.getAllByRole("button", { name: /node details/ });
}

function expandedFlags(): boolean[] {
  return nodeToggles().map((el) => el.getAttribute("aria-expanded") === "true");
}

function CanvasHarness({ graph }: { graph: CanvasGraph }) {
  const store = useWorkflowCanvasReducer(graph);
  const graphActions = useWorkflowGraphActions(store);
  return <WorkflowCanvas store={store} graphActions={graphActions} />;
}

describe("Expand all nodes — read-only graph (Graph page, run screens)", () => {
  it("expands every node and flips to a collapse-all control", async () => {
    const user = userEvent.setup();
    render(
      <WorkflowGraphView
        triggers={GRAPH.triggers}
        agents={GRAPH.agents}
        humans={GRAPH.humans ?? []}
        edges={GRAPH.edges}
      />,
    );

    expect(nodeToggles()).toHaveLength(NODE_COUNT);
    expect(expandedFlags()).toEqual([false, false, false, false]);
    expect(screen.queryByRole("button", { name: "Collapse all nodes" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Expand all nodes" }));

    expect(expandedFlags()).toEqual([true, true, true, true]);
    expect(screen.queryByRole("button", { name: "Expand all nodes" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Collapse all nodes" }));

    expect(expandedFlags()).toEqual([false, false, false, false]);
    expect(screen.getByRole("button", { name: "Expand all nodes" })).toBeInTheDocument();
  });

  it("disables the control when the graph has no nodes", () => {
    render(<WorkflowGraphView triggers={[]} agents={[]} humans={[]} edges={[]} />);

    expect(screen.getByRole("button", { name: "Expand all nodes" })).toBeDisabled();
  });
});

describe("Expand all nodes — published Graph page", () => {
  it("starts with every node collapsed, until the viewer opens them", async () => {
    const user = userEvent.setup();
    render(<PublishedGraph graph={GRAPH} toolCount={0} />);

    expect(nodeToggles()).toHaveLength(NODE_COUNT);
    expect(expandedFlags()).toEqual([false, false, false, false]);

    await user.click(nodeToggles()[1]);
    expect(expandedFlags()).toEqual([false, true, false, false]);
  });

  it("keeps a graph that arrives after the first render collapsed", () => {
    const empty: CanvasGraph = { triggers: [], agents: [], humans: [], edges: [] };
    const { rerender } = render(<PublishedGraph graph={empty} toolCount={0} />);
    expect(screen.queryAllByRole("button", { name: /node details/ })).toHaveLength(0);

    rerender(<PublishedGraph graph={GRAPH} toolCount={0} />);
    expect(expandedFlags()).toEqual([false, false, false, false]);
  });
});

describe("Expand all nodes — editable canvas", () => {
  it("expands every node from the canvas toolbar", async () => {
    const user = userEvent.setup();
    render(<CanvasHarness graph={GRAPH} />);

    expect(nodeToggles()).toHaveLength(NODE_COUNT);
    expect(expandedFlags()).toEqual([false, false, false, false]);

    await user.click(screen.getByRole("button", { name: "Expand all nodes" }));

    expect(expandedFlags()).toEqual([true, true, true, true]);

    await user.click(screen.getByRole("button", { name: "Collapse all nodes" }));

    expect(expandedFlags()).toEqual([false, false, false, false]);
  });
});
