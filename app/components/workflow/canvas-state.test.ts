import { describe, expect, it } from "vitest";

import {
  createInitialWorkflowCanvasState,
  findUnreachableNodes,
  UNDO_STACK_LIMIT,
  workflowCanvasReducer,
  type WorkflowCanvasState,
} from "~/components/workflow/canvas-state";
import type { CanvasAgent, CanvasHuman, CanvasTrigger, WorkflowEdge } from "~/components/workflow/canvas-model";

function agent(id: string, x = 0, y = 0): CanvasAgent {
  return { id, x, y };
}
function trigger(id: string, x = 0, y = 0): CanvasTrigger {
  return { id, x, y, definitions: [] };
}
function human(id: string, x = 0, y = 0): CanvasHuman {
  return { id, x, y };
}
function edge(fromKind: WorkflowEdge["fromKind"], fromId: string, toKind: WorkflowEdge["toKind"], toId: string): WorkflowEdge {
  return { id: `${fromId}->${toId}`, fromKind, fromId, toKind, toId };
}

describe("findUnreachableNodes", () => {
  it("marks agents not reachable from any trigger", () => {
    const triggers = [trigger("t1")];
    const agents = [agent("a1"), agent("a2")];
    const edges = [edge("trigger", "t1", "agent", "a1")];
    expect(findUnreachableNodes(triggers, agents, [], [], edges)).toEqual({
      agentIds: ["a2"],
      humanIds: [],
      fileUploadIds: [],
    });
  });

  it("treats chained agents as reachable", () => {
    const triggers = [trigger("t1")];
    const agents = [agent("a1"), agent("a2")];
    const humans = [human("h1")];
    const edges = [
      edge("trigger", "t1", "agent", "a1"),
      edge("agent", "a1", "agent", "a2"),
      edge("agent", "a2", "human", "h1"),
    ];
    expect(findUnreachableNodes(triggers, agents, humans, [], edges)).toEqual({
      agentIds: [],
      humanIds: [],
      fileUploadIds: [],
    });
  });

  it("marks all agents unreachable when there are no triggers", () => {
    const agents = [agent("a1")];
    expect(findUnreachableNodes([], agents, [], [], [])).toEqual({
      agentIds: ["a1"],
      humanIds: [],
      fileUploadIds: [],
    });
  });
});

describe("workflowCanvasReducer", () => {
  it("records history on graph mutations and supports undo/redo", () => {
    let state = createInitialWorkflowCanvasState({
      triggers: [],
      agents: [agent("a1", 10, 10)],
      humans: [],
      fileUploads: [],
      edges: [],
    });
    state = workflowCanvasReducer(state, {
      type: "SET_AGENTS",
      agents: [agent("a1", 50, 50)],
    });
    expect(state.agents[0]?.x).toBe(50);
    expect(state.undoStack).toHaveLength(1);

    state = workflowCanvasReducer(state, { type: "UNDO" });
    expect(state.agents[0]?.x).toBe(10);
    expect(state.redoStack).toHaveLength(1);

    state = workflowCanvasReducer(state, { type: "REDO" });
    expect(state.agents[0]?.x).toBe(50);
  });

  it("does not push history for camera or selection changes", () => {
    let state = createInitialWorkflowCanvasState();
    state = workflowCanvasReducer(state, {
      type: "SET_CAMERA",
      camera: { pan: { x: 1, y: 2 }, zoom: 0.5 },
    });
    state = workflowCanvasReducer(state, { type: "SET_SELECTED_AGENT_ID", id: "a1" });
    expect(state.undoStack).toHaveLength(0);
    expect(state.camera.zoom).toBe(0.5);
    expect(state.selectedAgentId).toBe("a1");
  });

  it("skips history when skipHistory is set", () => {
    let state = createInitialWorkflowCanvasState({
      triggers: [],
      agents: [agent("a1")],
      humans: [],
      fileUploads: [],
      edges: [],
    });
    state = workflowCanvasReducer(state, {
      type: "SET_AGENTS",
      agents: [agent("a1", 9, 9)],
      skipHistory: true,
    });
    expect(state.undoStack).toHaveLength(0);
  });

  it("caps the undo stack", () => {
    let state = createInitialWorkflowCanvasState({
      triggers: [],
      agents: [agent("a1")],
      humans: [],
      fileUploads: [],
      edges: [],
    });
    for (let i = 0; i < UNDO_STACK_LIMIT + 5; i++) {
      state = workflowCanvasReducer(state, {
        type: "SET_AGENTS",
        agents: [agent("a1", i, i)],
      });
    }
    expect(state.undoStack.length).toBe(UNDO_STACK_LIMIT);
  });

  it("replays a compact glide as one undo entry", () => {
    // What `runCompactLayout` does: push history once, then land every tween
    // frame with skipHistory so the whole glide undoes in a single step.
    let state: WorkflowCanvasState = createInitialWorkflowCanvasState({
      triggers: [trigger("t1", 100, 100)],
      agents: [agent("a1", 900, 900)],
      humans: [],
      fileUploads: [],
      edges: [edge("trigger", "t1", "agent", "a1")],
    });
    state = workflowCanvasReducer(state, { type: "PUSH_HISTORY" });
    for (const x of [800, 600, 420]) {
      state = workflowCanvasReducer(state, {
        type: "SET_GRAPH",
        graph: { ...state, agents: [agent("a1", x, 100)] },
        skipHistory: true,
      });
    }
    expect(state.undoStack.length).toBe(1);
    expect(state.agents[0]!.x).toBe(420);

    state = workflowCanvasReducer(state, { type: "UNDO" });
    expect(state.agents[0]!.x).toBe(900);
    expect(state.agents[0]!.y).toBe(900);
  });
});

describe("RESEED", () => {
  const triggerNode = trigger("t1");
  const seededState = () => {
    let s = createInitialWorkflowCanvasState();
    s = workflowCanvasReducer(s, { type: "SET_TRIGGERS", triggers: [triggerNode] });
    s = workflowCanvasReducer(s, { type: "SET_SELECTED_TRIGGER_ID", id: "t1" });
    s = workflowCanvasReducer(s, { type: "SET_CAMERA", camera: { pan: { x: 5, y: 6 }, zoom: 2 } });
    return s;
  };

  it("replaces the graph and clears selection/history", () => {
    const next = workflowCanvasReducer(seededState(), {
      type: "RESEED",
      graph: { triggers: [], agents: [], humans: [], fileUploads: [], edges: [] },
      camera: null,
    });
    expect(next.triggers).toEqual([]);
    expect(next.selectedTriggerId).toBeNull();
    expect(next.undoStack).toEqual([]);
    expect(next.redoStack).toEqual([]);
    expect(next.camera).toEqual({ pan: { x: 0, y: 0 }, zoom: 1 });
  });

  it("keeps the current camera when camera is \"keep\"", () => {
    const next = workflowCanvasReducer(seededState(), {
      type: "RESEED",
      graph: { triggers: [], agents: [], humans: [], fileUploads: [], edges: [] },
      camera: "keep",
    });
    expect(next.camera).toEqual({ pan: { x: 5, y: 6 }, zoom: 2 });
  });

  it("applies an explicit camera", () => {
    const next = workflowCanvasReducer(seededState(), {
      type: "RESEED",
      graph: { triggers: [triggerNode], agents: [], humans: [], fileUploads: [], edges: [] },
      camera: { pan: { x: 1, y: 2 }, zoom: 0.5 },
    });
    expect(next.camera).toEqual({ pan: { x: 1, y: 2 }, zoom: 0.5 });
    expect(next.triggers).toHaveLength(1);
  });
});
