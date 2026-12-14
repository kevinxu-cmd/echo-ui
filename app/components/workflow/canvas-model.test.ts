import { describe, expect, it } from "vitest";
import {
  agentInputRequired,
  agentsMissingDraftRunInput,
  type CanvasAgent,
  type CanvasGraph,
  type WorkflowEdge,
} from "./canvas-model";

function agent(partial: Partial<CanvasAgent> & { id: string }): CanvasAgent {
  return { x: 0, y: 0, assigned: true, libraryName: partial.libraryName ?? "Agent", ...partial };
}

function edge(
  fromKind: WorkflowEdge["fromKind"],
  fromId: string,
  toKind: WorkflowEdge["toKind"],
  toId: string,
): WorkflowEdge {
  return { id: `${fromId}->${toId}`, fromKind, fromId, toKind, toId };
}

describe("agentsMissingDraftRunInput", () => {
  it("requires Input on trigger-fed agents with empty Input", () => {
    const graph: CanvasGraph = {
      triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
      agents: [agent({ id: "a1", libraryName: "Engineer" })],
      humans: [],
      edges: [edge("trigger", "t1", "agent", "a1")],
    };
    expect(agentsMissingDraftRunInput(graph).map((a) => a.id)).toEqual(["a1"]);
  });

  it("skips trigger-fed agents that already have Input", () => {
    const graph: CanvasGraph = {
      triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
      agents: [agent({ id: "a1", libraryName: "Engineer", input: "design a bridge" })],
      humans: [],
      edges: [edge("trigger", "t1", "agent", "a1")],
    };
    expect(agentsMissingDraftRunInput(graph)).toEqual([]);
  });

  it("does not require Input on agents downstream of another agent", () => {
    const graph: CanvasGraph = {
      triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
      agents: [
        agent({ id: "eng", libraryName: "Engineer", input: "write a plan" }),
        agent({ id: "gws", libraryName: "Google Workspace" }),
      ],
      humans: [],
      edges: [
        edge("trigger", "t1", "agent", "eng"),
        edge("agent", "eng", "agent", "gws"),
      ],
    };
    expect(agentsMissingDraftRunInput(graph)).toEqual([]);
  });

  it("names the agent a checkpoint feeds — approval output is a decision, not a task", () => {
    const graph: CanvasGraph = {
      triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
      agents: [
        agent({ id: "eng", libraryName: "Engineer", input: "write a plan" }),
        agent({ id: "gws", libraryName: "Google Workspace" }),
      ],
      humans: [{ id: "h1", x: 0, y: 0 }],
      edges: [
        edge("trigger", "t1", "agent", "eng"),
        edge("agent", "eng", "human", "h1"),
        edge("human", "h1", "agent", "gws"),
      ],
    };
    expect(agentsMissingDraftRunInput(graph).map((a) => a.libraryName)).toEqual([
      "Google Workspace",
    ]);
  });

  it("names every agent left without a task of its own", () => {
    const graph: CanvasGraph = {
      triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
      agents: [
        agent({ id: "eng", libraryName: "Engineer" }),
        agent({ id: "gws", libraryName: "Google Workspace" }),
      ],
      humans: [{ id: "h1", x: 0, y: 0 }],
      edges: [
        edge("trigger", "t1", "agent", "eng"),
        edge("agent", "eng", "human", "h1"),
        edge("human", "h1", "agent", "gws"),
      ],
    };
    expect(agentsMissingDraftRunInput(graph).map((a) => a.libraryName)).toEqual([
      "Engineer",
      "Google Workspace",
    ]);
  });
});

describe("agentInputRequired", () => {
  it("requires Input on an agent with no upstream at all", () => {
    expect(agentInputRequired([], "a1")).toBe(true);
  });

  it("requires Input on a trigger-fed agent", () => {
    expect(agentInputRequired([edge("trigger", "t1", "agent", "a1")], "a1")).toBe(true);
  });

  it("does not require Input downstream of another agent", () => {
    expect(agentInputRequired([edge("agent", "eng", "agent", "gws")], "gws")).toBe(false);
  });

  // A checkpoint emits a decision envelope ({"decision":"approved",…}), not
  // prose, so it cannot stand in for the agent's task.
  it("requires Input downstream of a checkpoint", () => {
    expect(agentInputRequired([edge("human", "h1", "agent", "gws")], "gws")).toBe(true);
  });

  it("requires Input downstream of a file upload", () => {
    expect(agentInputRequired([edge("file_upload", "f1", "agent", "gws")], "gws")).toBe(true);
  });

  it("still drops the requirement when an agent also feeds it alongside a checkpoint", () => {
    const edges = [edge("human", "h1", "agent", "gws"), edge("agent", "eng", "agent", "gws")];
    expect(agentInputRequired(edges, "gws")).toBe(false);
  });

  it("ignores edges that leave this agent", () => {
    expect(agentInputRequired([edge("agent", "a1", "agent", "a2")], "a1")).toBe(true);
  });
});
