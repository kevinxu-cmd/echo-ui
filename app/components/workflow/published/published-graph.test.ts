import { describe, expect, it } from "vitest";

import type { CanvasAgent, CanvasGraph } from "~/components/workflow/canvas-model";
import { buildWorkflowSpine } from "~/components/workflow/workflow-spine-model";
import { shapeSummaryLine } from "./published-graph";

const t = ((_key: string, fallback: string, opts?: Record<string, unknown>) => {
  let result = fallback;
  if (opts) for (const [k, v] of Object.entries(opts)) result = result.replaceAll(`{{${k}}}`, String(v));
  return result;
}) satisfies Parameters<typeof import("./published-graph").shapeSummaryLine>[1];

function agentNode(overrides: Partial<CanvasAgent> = {}): CanvasAgent {
  return { id: "a1", x: 0, y: 0, ...overrides };
}

describe("shapeSummaryLine", () => {
  const parallelGraph: CanvasGraph = {
    triggers: [{ id: "t", x: 0, y: 0, definitions: [] }],
    agents: [
      agentNode({ id: "seed" }),
      agentNode({ id: "news" }),
      agentNode({ id: "fin" }),
    ],
    humans: [{ id: "signoff", x: 0, y: 0 }],
    edges: [
      { id: "e1", fromKind: "trigger", fromId: "t", toKind: "agent", toId: "seed" },
      { id: "e2", fromKind: "agent", fromId: "seed", toKind: "agent", toId: "news" },
      { id: "e3", fromKind: "agent", fromId: "seed", toKind: "agent", toId: "fin" },
      { id: "e4", fromKind: "agent", fromId: "news", toKind: "human", toId: "signoff" },
      { id: "e5", fromKind: "agent", fromId: "fin", toKind: "human", toId: "signoff" },
    ],
  };

  it("states counts and the widest concurrent layer", () => {
    const entries = buildWorkflowSpine(parallelGraph);
    const line = shapeSummaryLine(entries, t, { nodes: 5, agents: 3, tools: 6, approvals: 1 });
    expect(line).toBe("5 nodes · 3 agents · 6 tools · 1 approval · runs up to 2 steps at once");
  });

  it("calls a chain without groups fully sequential and hides zero counts", () => {
    const chain: CanvasGraph = {
      triggers: [{ id: "t", x: 0, y: 0, definitions: [] }],
      agents: [agentNode({ id: "a" })],
      edges: [{ id: "e1", fromKind: "trigger", fromId: "t", toKind: "agent", toId: "a" }],
    };
    const entries = buildWorkflowSpine(chain);
    const line = shapeSummaryLine(entries, t, { nodes: 2, agents: 1, tools: 0, approvals: 0 });
    expect(line).toBe("2 nodes · 1 agent · fully sequential");
  });
});
