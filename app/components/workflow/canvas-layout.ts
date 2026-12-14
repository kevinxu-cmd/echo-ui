/**
 * Geometry helpers shared by the workflow canvas layout passes.
 * Node placement itself lives in `canvas-compact.ts` (the "Compact" action) and
 * `canvas-serialize.ts` (first placement for graphs that carry no positions).
 */

import type {
  CanvasAgent,
  CanvasFileUpload,
  CanvasHuman,
  CanvasNodeKind,
  CanvasTrigger,
  PortSide,
  WorkflowEdge,
} from "~/components/workflow/canvas-model";

export type LayoutGraph = {
  triggers: CanvasTrigger[];
  agents: CanvasAgent[];
  humans: CanvasHuman[];
  fileUploads: CanvasFileUpload[];
  edges: WorkflowEdge[];
};

const PORT_DX = 110;
/** Keep in sync with `WORKFLOW_NODE_PORT_DY` in canvas.tsx (visual node half-height). */
const PORT_DY = 50;
const OUTPUT_SIDES: PortSide[] = ["right", "bottom"];
const INPUT_SIDES: PortSide[] = ["left", "top"];

function portOffset(side: PortSide): { x: number; y: number } {
  if (side === "right") return { x: PORT_DX, y: 0 };
  if (side === "left") return { x: -PORT_DX, y: 0 };
  if (side === "bottom") return { x: 0, y: PORT_DY };
  return { x: 0, y: -PORT_DY };
}

/** Pick the output→input port pair that minimizes wire length for two node centers. */
export function bestPortSides(
  fromCenter: { x: number; y: number },
  toCenter: { x: number; y: number },
): { fromSide: PortSide; toSide: PortSide } {
  let best: { fromSide: PortSide; toSide: PortSide; score: number } = {
    fromSide: "right",
    toSide: "left",
    score: Number.POSITIVE_INFINITY,
  };
  for (const fromSide of OUTPUT_SIDES) {
    for (const toSide of INPUT_SIDES) {
      const a = portOffset(fromSide);
      const b = portOffset(toSide);
      const score = Math.hypot(
        toCenter.x + b.x - (fromCenter.x + a.x),
        toCenter.y + b.y - (fromCenter.y + a.y),
      );
      if (score < best.score) best = { fromSide, toSide, score };
    }
  }
  return { fromSide: best.fromSide, toSide: best.toSide };
}

function centerOf(
  graph: LayoutGraph,
  kind: CanvasNodeKind,
  id: string,
): { x: number; y: number } | null {
  if (kind === "trigger") {
    const n = graph.triggers.find((t) => t.id === id);
    return n ? { x: n.x, y: n.y } : null;
  }
  if (kind === "agent") {
    const n = graph.agents.find((a) => a.id === id);
    return n ? { x: n.x, y: n.y } : null;
  }
  if (kind === "human") {
    const n = graph.humans.find((h) => h.id === id);
    return n ? { x: n.x, y: n.y } : null;
  }
  if (kind === "file_upload") {
    const n = graph.fileUploads.find((f) => f.id === id);
    return n ? { x: n.x, y: n.y } : null;
  }
  return null;
}

/** Freeze each edge’s ports for the current node positions (one-shot, not continuous). */
export function bakeEdgePortSides(graph: LayoutGraph): LayoutGraph {
  return {
    ...graph,
    edges: graph.edges.map((edge) => {
      const from = centerOf(graph, edge.fromKind, edge.fromId);
      const to = centerOf(graph, edge.toKind, edge.toId);
      if (!from || !to) return edge;
      const sides = bestPortSides(from, to);
      return { ...edge, ...sides };
    }),
  };
}
