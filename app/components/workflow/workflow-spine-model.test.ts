import { describe, expect, it } from "vitest";

import type { CanvasAgent, CanvasGraph, CanvasHuman, CanvasTrigger, WorkflowEdge } from "./canvas-model";
import {
  buildWorkflowSpine,
  spineLayers,
  spineLeaves,
  visibleSpineRows,
  type SpineGroup,
} from "./workflow-spine-model";

function trigger(id: string): CanvasTrigger {
  return { id, x: 0, y: 0, definitions: [] };
}
function agent(id: string): CanvasAgent {
  return { id, x: 0, y: 0 };
}
function human(id: string): CanvasHuman {
  return { id, x: 0, y: 0 };
}
function edge(fromId: string, toId: string, kinds?: { from?: "trigger" | "agent" | "human"; to?: "trigger" | "agent" | "human" }): WorkflowEdge {
  return {
    id: `${fromId}->${toId}`,
    fromKind: kinds?.from ?? "agent",
    fromId,
    toKind: kinds?.to ?? "agent",
    toId,
  };
}

/**
 * The "Company Research Brief" shape: trigger -> seed -> 4 concurrent research
 * agents -> compose -> checkpoint -> 2 concurrent delivery agents.
 */
function researchGraph(): CanvasGraph {
  return {
    triggers: [trigger("t1")],
    agents: [
      agent("seed"),
      agent("news"),
      agent("fin"),
      agent("prod"),
      agent("lead"),
      agent("compose"),
      agent("hubspot"),
      agent("slack"),
    ],
    humans: [human("signoff")],
    edges: [
      edge("t1", "seed", { from: "trigger" }),
      edge("seed", "news"),
      edge("seed", "fin"),
      edge("seed", "prod"),
      edge("seed", "lead"),
      edge("news", "compose"),
      edge("fin", "compose"),
      edge("prod", "compose"),
      edge("lead", "compose"),
      edge("compose", "signoff", { to: "human" }),
      edge("signoff", "hubspot", { from: "human" }),
      edge("signoff", "slack", { from: "human" }),
    ],
  };
}

describe("spineLayers", () => {
  it("layers by longest path from the trigger", () => {
    const layers = spineLayers(researchGraph()).map((l) => l.map((n) => n.id));
    expect(layers).toEqual([
      ["t1"],
      ["seed"],
      ["news", "fin", "prod", "lead"],
      ["compose"],
      ["signoff"],
      ["hubspot", "slack"],
    ]);
  });

  it("uses the LONGEST path, so a join sits after its slowest branch", () => {
    // a -> b -> c -> join, and a -> join directly. join must land after c.
    const graph: CanvasGraph = {
      triggers: [trigger("t")],
      agents: [agent("b"), agent("c"), agent("join")],
      edges: [
        edge("t", "b", { from: "trigger" }),
        edge("b", "c"),
        edge("c", "join"),
        edge("t", "join", { from: "trigger" }),
      ],
    };
    const layers = spineLayers(graph).map((l) => l.map((n) => n.id));
    expect(layers).toEqual([["t"], ["b"], ["c"], ["join"]]);
  });

  it("keeps ids that collide across kinds separate", () => {
    // An agent and a checkpoint may legitimately share an id string.
    const graph: CanvasGraph = {
      triggers: [trigger("t")],
      agents: [agent("dup")],
      humans: [human("dup")],
      edges: [edge("t", "dup", { from: "trigger", to: "agent" }), edge("dup", "dup", { from: "agent", to: "human" })],
    };
    const layers = spineLayers(graph);
    expect(layers.map((l) => l.map((n) => `${n.kind}:${n.id}`))).toEqual([
      ["trigger:t"],
      ["agent:dup"],
      ["human:dup"],
    ]);
  });

  it("parks unreachable nodes in a trailing layer, not alongside the trigger", () => {
    const graph: CanvasGraph = {
      triggers: [trigger("t")],
      agents: [agent("a"), agent("floating")],
      edges: [edge("t", "a", { from: "trigger" })],
    };
    const layers = spineLayers(graph).map((l) => l.map((n) => n.id));
    expect(layers).toEqual([["t"], ["a"], ["floating"]]);
  });

  it("terminates on a cyclic graph instead of spinning", () => {
    const graph: CanvasGraph = {
      triggers: [],
      agents: [agent("a"), agent("b")],
      edges: [edge("a", "b"), edge("b", "a")],
    };
    expect(() => spineLayers(graph)).not.toThrow();
    expect(spineLayers(graph).length).toBeGreaterThan(0);
  });
});

describe("buildWorkflowSpine", () => {
  it("makes single-node layers leaves and concurrent layers groups", () => {
    const spine = buildWorkflowSpine(researchGraph());
    expect(spine.map((e) => e.type)).toEqual(["leaf", "leaf", "group", "leaf", "leaf", "group"]);

    const fanout = spine[2] as SpineGroup;
    expect(fanout.label).toBe("Parallel");
    expect(fanout.id).toBe("group:2");
    expect(fanout.children.map((c) => c.id)).toEqual(["news", "fin", "prod", "lead"]);
  });

  it("numbers agents to match the canvas and drops a sublabel that repeats the label", () => {
    const spine = buildWorkflowSpine(researchGraph(), { labels: { news: "Web Research" } });
    const fanout = spine[2] as SpineGroup;
    const news = fanout.children[0]!;
    // "news" is the 2nd agent in graph order.
    expect(news.label).toBe("Web Research");
    expect(news.sublabel).toBe("Agent_2");

    const unnamed = fanout.children[1]!;
    expect(unnamed.label).toBe("Agent_3");
    expect(unnamed.sublabel).toBeNull();
  });
});

describe("visibleSpineRows", () => {
  it("hides children of collapsed groups only", () => {
    const spine = buildWorkflowSpine(researchGraph());
    const all = visibleSpineRows(spine, new Set());
    expect(all).toHaveLength(6 + 4 + 2);

    const collapsed = visibleSpineRows(spine, new Set(["group:2"]));
    expect(collapsed).toHaveLength(6 + 2);
    expect(collapsed.some((r) => r.id === "news")).toBe(false);
    expect(collapsed.some((r) => r.id === "hubspot")).toBe(true);
  });
});

describe("spineLeaves", () => {
  it("flattens every node in spine order, groups excluded", () => {
    const leaves = spineLeaves(buildWorkflowSpine(researchGraph()));
    expect(leaves.map((l) => l.id)).toEqual([
      "t1",
      "seed",
      "news",
      "fin",
      "prod",
      "lead",
      "compose",
      "signoff",
      "hubspot",
      "slack",
    ]);
    expect(leaves.every((l) => l.type === "leaf")).toBe(true);
  });
});
