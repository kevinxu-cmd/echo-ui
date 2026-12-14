import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { WorkflowGraphView } from "./canvas";
import type { CanvasGraph } from "./canvas-model";

/** trigger -> agent, the smallest graph that draws a node and an edge. */
const GRAPH: CanvasGraph = {
  triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
  agents: [{ id: "a1", x: 240, y: 0 }],
  humans: [],
  edges: [{ id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "a1" }],
};

function renderGraph(className?: string) {
  return render(
    <WorkflowGraphView
      className={className}
      triggers={GRAPH.triggers}
      agents={GRAPH.agents}
      humans={GRAPH.humans ?? []}
      edges={GRAPH.edges}
    />,
  );
}

describe("WorkflowGraphView sizing contract", () => {
  /**
   * Both hosts (canvas Run mode, the published Graph page) fill a relatively
   * positioned parent with `absolute inset-0`. The component's own root carries
   * a base `relative`, and Tailwind emits `.relative` AFTER `.absolute`, so a
   * plain string concat leaves the base class winning the cascade: the box stops
   * stretching, collapses to zero height (every child is absolutely positioned),
   * and the graph never appears.
   */
  it("lets a caller's position utility replace the base one", () => {
    const { container } = renderGraph("absolute inset-0");
    const root = container.firstElementChild as HTMLElement;

    expect(root.classList.contains("absolute")).toBe(true);
    expect(root.classList.contains("relative")).toBe(false);
  });
});
