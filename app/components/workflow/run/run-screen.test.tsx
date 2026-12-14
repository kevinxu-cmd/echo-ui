import { describe, expect, it } from "vitest";

import type { CanvasGraph } from "~/components/workflow/canvas-model";
import type { RunTab } from "~/hooks/use-run-tabs";
import type { RunDetail, RunStepDetail } from "~/lib/workflows.mappers";
import {
  findWaitingStep,
  resolveGraphVersionId,
  resolveRunGraphSource,
  resolveRunNodeDescriptor,
  runTabStripItems,
} from "./run-screen";

function step(overrides: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "step-1",
    nodeId: "node-1",
    nodeType: "agent",
    agentId: null,
    agentName: null,
    status: "succeeded",
    inputData: null,
    outputData: null,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    model: null,
    startedAt: null,
    completedAt: null,
    durationMs: null,
    ...overrides,
  };
}

function detail(overrides: Partial<RunDetail> = {}): RunDetail {
  return {
    id: "run-12345678",
    workflowId: "wf-1",
    runNumber: 1,
    workflowName: "Test workflow",
    versionId: "ver-1",
    versionNumber: 1,
    sourceDraftId: "draft-1",
    sourceDraftVersionId: "draft-ver-4",
    status: "succeeded",
    triggerType: "manual",
    input: null,
    output: null,
    error: null,
    runError: null,
    durationMs: null,
    totalTokens: null,
    totalCost: null,
    createdBy: "user-1",
    createdByName: "Ada",
    createdAt: 0,
    startedAt: null,
    completedAt: null,
    steps: [],
    events: [],
    actions: [],
    ...overrides,
  };
}

function tab(overrides: Partial<RunTab> = {}): RunTab {
  return {
    runId: "run-12345678",
    detail: null,
    steps: [],
    status: null,
    runError: null,
    streaming: false,
    loadFailed: false,
    streamNotes: [],
    ...overrides,
  };
}

const GRAPH: CanvasGraph = {
  triggers: [
    {
      id: "trigger-1",
      x: 0,
      y: 0,
      definitions: [],
    } as unknown as CanvasGraph["triggers"][number],
  ],
  agents: [
    {
      id: "agent-1",
      x: 0,
      y: 0,
      assigned: true,
      libraryName: "Research Agent",
    } as unknown as CanvasGraph["agents"][number],
  ],
  humans: [{ id: "human-1", x: 0, y: 0 } as unknown as NonNullable<CanvasGraph["humans"]>[number]],
  edges: [],
};

describe("runTabStripItems", () => {
  it("names a seeded tab Run {n} and dates it, with no version", () => {
    const items = runTabStripItems(
      [
        tab({
          detail: detail({ runNumber: 12, createdAt: 0 }),
          status: "succeeded",
        }),
      ],
      120_000,
      "UTC",
    );
    expect(items).toHaveLength(1);
    expect(items[0].label).toBe("Run 12");
    expect(items[0]).not.toHaveProperty("tag");
    expect(items[0].sublabel).toBe("2m ago");
    expect(items[0].status).toBe("succeeded");
  });

  it("falls back to a plain Run for a run the backend did not number", () => {
    const items = runTabStripItems([tab({ detail: detail({ runNumber: 0 }) })], 0, "UTC");
    expect(items[0].label).toBe("Run");
  });

  it("degrades to a plain Run with no sublabel while the seed fetch is pending", () => {
    const items = runTabStripItems([tab()], 0, "UTC");
    expect(items[0].label).toBe("Run");
    expect(items[0].sublabel).toBeNull();
    expect(items[0].status).toBeNull();
  });

  it("falls back to the detail status when the streamed status is unset", () => {
    const items = runTabStripItems([tab({ detail: detail({ status: "failed" }) })], 0, "UTC");
    expect(items[0].status).toBe("failed");
  });
});

describe("findWaitingStep", () => {

  it("returns the LAST waiting row - a checkpoint rerun can leave a deleted row's stale ghost earlier", () => {
    const stale = step({ id: "ghost", status: "waiting" });
    const live = step({ id: "live", status: "waiting" });
    expect(findWaitingStep([stale, step({ id: "mid" }), live])).toBe(live);
  });
});

describe("resolveRunNodeDescriptor", () => {
  it("names an agent node from the graph and suppresses the duplicate agentName subtitle", () => {
    const d = resolveRunNodeDescriptor(GRAPH, "agent-1", [
      step({ nodeId: "agent-1", agentName: "Research Agent" }),
    ]);
    expect(d.label).toBe("Research Agent");
    expect(d.kind).toBe("agent");
    expect(d.nodeType).toBe("agent");
    expect(d.agentName).toBeNull();
  });

  it("prefers the executed step's backend node type over the graph kind", () => {
    const d = resolveRunNodeDescriptor(GRAPH, "human-1", [
      step({ nodeId: "human-1", nodeType: "checkpoint", status: "waiting" }),
    ]);
    expect(d.kind).toBe("human");
    expect(d.nodeType).toBe("checkpoint");
    expect(d.label).toBe("Checkpoint");
  });

  it("derives trigger/checkpoint node types from the graph when the node never executed", () => {
    expect(resolveRunNodeDescriptor(GRAPH, "trigger-1", []).nodeType).toBe("trigger");
    expect(resolveRunNodeDescriptor(GRAPH, "human-1", []).nodeType).toBe("checkpoint");
  });

  it("still resolves a node missing from the graph via its executions (definition drift)", () => {
    const d = resolveRunNodeDescriptor(GRAPH, "gone-node", [
      step({ nodeId: "gone-node", nodeType: "loop" }),
    ]);
    expect(d.kind).toBeNull();
    expect(d.nodeType).toBe("loop");
    expect(d.label).toBe("Loop");
  });

  it("labels a graphless node with its agent name and drops the duplicate subtitle", () => {
    const d = resolveRunNodeDescriptor(null, "n1", [
      step({ nodeId: "n1", agentName: "GPT Researcher" }),
    ]);
    // No graph: the label falls back to the agent name itself.
    expect(d.label).toBe("GPT Researcher");
    expect(d.agentName).toBeNull();
  });

  it("handles a fully unknown node without crashing", () => {
    const d = resolveRunNodeDescriptor(null, "mystery", []);
    expect(d).toEqual({ label: "Agent", nodeType: "agent", agentName: null, kind: null });
  });
});

describe("resolveGraphVersionId", () => {
  it("lets the host override the run's own version id", () => {
    // A draft run's detail.versionId points at a throwaway carrier snapshot that
    // is not in the draft's version history, so the version tab that launched
    // the run is the only thing that knows which draft version it executed.
    expect(resolveGraphVersionId("draft-ver-8", "carrier-ver-10")).toBe("draft-ver-8");
  });

  it("falls back to the run's version id when the host has no opinion", () => {
    expect(resolveGraphVersionId(null, "pub-ver-4")).toBe("pub-ver-4");
    expect(resolveGraphVersionId(undefined, "pub-ver-4")).toBe("pub-ver-4");
  });
});

describe("resolveRunGraphSource", () => {
  const own = { nodes: [{ id: "own" }] };
  const stand = { nodes: [{ id: "stand" }] };
  const fallback = { definition: stand, label: "the current draft" };

  it("always prefers the run's own version over the fallback", () => {
    const versions = new Map([["v-4", own]]);
    expect(resolveRunGraphSource(versions, "v-4", fallback)).toEqual({
      definition: own,
      isFallback: false,
    });
  });

  it("substitutes the fallback when the run's version is missing, and says so", () => {
    const versions = new Map([["v-4", own]]);
    // A run on a deleted/foreign version still gets a map to look at.
    expect(resolveRunGraphSource(versions, "v-3", fallback)).toEqual({
      definition: stand,
      isFallback: true,
    });
    expect(resolveRunGraphSource(new Map(), null, fallback)).toEqual({
      definition: stand,
      isFallback: true,
    });
  });

  it("reports nothing to draw when neither source exists", () => {
    expect(resolveRunGraphSource(new Map(), "v-3", null)).toEqual({
      definition: null,
      isFallback: false,
    });
    expect(resolveRunGraphSource(new Map(), "v-3", undefined)).toEqual({
      definition: null,
      isFallback: false,
    });
  });
});
