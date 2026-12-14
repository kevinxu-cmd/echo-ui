import { describe, expect, it } from "vitest";

import type { CanvasGraph } from "./canvas-model";
import { preflightPasses, runPreflight, type PreflightIssue } from "./run-preflight";

function graph(over: Partial<CanvasGraph> = {}): CanvasGraph {
  return { triggers: [], agents: [], humans: [], edges: [], ...over };
}

const linkedAgent = {
  id: "a1",
  x: 0,
  y: 0,
  assigned: true,
  agentId: "lib-1",
  libraryName: "Researcher",
  input: "Summarize the ticket",
};

const trigger = {
  id: "t1",
  x: 0,
  y: 0,
  definitions: [{ id: "d1", triggerAddKind: "webhook" as const }],
};

const wired = {
  id: "e1",
  fromKind: "trigger" as const,
  fromId: "t1",
  toKind: "agent" as const,
  toId: "a1",
};

describe("runPreflight", () => {
  it("passes a linked, wired, webhook-triggered graph", () => {
    const issues = runPreflight({
      graph: graph({ triggers: [trigger], agents: [linkedAgent], edges: [wired] }),
      hasUnsavedChanges: false,
    });
    expect(issues).toEqual([]);
  });

  it("flags a graph with no agents", () => {
    const issues = runPreflight({
      graph: graph({
        triggers: [trigger],
        humans: [{ id: "h1", x: 0, y: 0 }],
        edges: [{ id: "e1", fromKind: "trigger", fromId: "t1", toKind: "human", toId: "h1" }],
      }),
      hasUnsavedChanges: false,
    });
    expect(issues.map((i) => i.code)).toContain("empty_graph");
  });

  it("flags a graph with no trigger", () => {
    const issues = runPreflight({
      graph: graph({ agents: [linkedAgent] }),
      hasUnsavedChanges: false,
    });
    expect(issues.map((i) => i.code)).toContain("no_trigger");
  });

  it("does not also call every node unreachable when there is no trigger", () => {
    const issues = runPreflight({
      graph: graph({ agents: [linkedAgent, { ...linkedAgent, id: "a2" }] }),
      hasUnsavedChanges: false,
    });
    expect(issues.map((i) => i.code)).toEqual(["no_trigger"]);
  });

  it("flags a trigger with no type", () => {
    const issues = runPreflight({
      graph: graph({
        triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
        agents: [linkedAgent],
        edges: [wired],
      }),
      hasUnsavedChanges: false,
    });
    expect(issues.map((i) => i.code)).toContain("trigger_no_type");
  });

  it("flags an agent with no library link and names the node", () => {
    const issues = runPreflight({
      graph: graph({ triggers: [trigger], agents: [{ id: "a1", x: 0, y: 0 }], edges: [wired] }),
      hasUnsavedChanges: false,
    });
    const issue = issues.find((i) => i.code === "agent_not_linked");
    expect(issue?.node).toEqual({ kind: "agent", id: "a1" });
  });

  it("flags a trigger-fed agent with no Input", () => {
    const issues = runPreflight({
      graph: graph({
        triggers: [trigger],
        agents: [{ ...linkedAgent, input: "" }],
        edges: [wired],
      }),
      hasUnsavedChanges: false,
    });
    expect(issues.map((i) => i.code)).toContain("agent_missing_input");
  });

  it("does not ask for Input on an agent fed by another agent", () => {
    const issues = runPreflight({
      graph: graph({
        triggers: [trigger],
        agents: [linkedAgent, { ...linkedAgent, id: "a2", input: "" }],
        edges: [
          wired,
          { id: "e2", fromKind: "agent", fromId: "a1", toKind: "agent", toId: "a2" },
        ],
      }),
      hasUnsavedChanges: false,
    });
    expect(issues.map((i) => i.code)).not.toContain("agent_missing_input");
  });

  it("flags a node the trigger cannot reach", () => {
    const issues = runPreflight({
      graph: graph({
        triggers: [trigger],
        agents: [linkedAgent, { ...linkedAgent, id: "a2" }],
        edges: [wired],
      }),
      hasUnsavedChanges: false,
    });
    const issue = issues.find((i) => i.code === "node_unreachable");
    expect(issue?.node).toEqual({ kind: "agent", id: "a2" });
  });

  it.each(["file_upload", "schedule", "manual"] as const)("accepts a %s trigger", (kind) => {
    const issues = runPreflight({
      graph: graph({
        triggers: [{ ...trigger, definitions: [{ id: "d1", triggerAddKind: kind }] }],
        agents: [linkedAgent],
        edges: [wired],
      }),
      hasUnsavedChanges: false,
    });
    expect(issues.map((i) => i.code)).not.toContain("trigger_kind_unsupported");
  });

  it("flags a schedule trigger with no cron expression", () => {
    const issues = runPreflight({
      graph: graph({
        triggers: [{ ...trigger, definitions: [{ id: "d1", triggerAddKind: "schedule" }] }],
        agents: [linkedAgent],
        edges: [wired],
      }),
      hasUnsavedChanges: false,
    });
    expect(issues.map((i) => i.code)).toContain("trigger_config_incomplete");
  });

  it("passes a schedule trigger with cron expression", () => {
    const issues = runPreflight({
      graph: graph({
        triggers: [{ ...trigger, definitions: [{ id: "d1", triggerAddKind: "schedule", cronExpression: "0 9 * * *" }] }],
        agents: [linkedAgent],
        edges: [wired],
      }),
      hasUnsavedChanges: false,
    });
    expect(issues.map((i) => i.code)).not.toContain("trigger_config_incomplete");
  });

  it("flags dangling edges", () => {
    const issues = runPreflight({
      graph: graph({
        triggers: [trigger],
        agents: [linkedAgent],
        edges: [
          wired,
          { id: "e2", fromKind: "agent", fromId: "a1", toKind: "agent", toId: "deleted-node" },
        ],
      }),
      hasUnsavedChanges: false,
    });
    expect(issues.map((i) => i.code)).toContain("edge_dangling");
  });

  it("reports unsaved changes without blocking", () => {
    const issues = runPreflight({
      graph: graph({ triggers: [trigger], agents: [linkedAgent], edges: [wired] }),
      hasUnsavedChanges: true,
    });
    const issue = issues.find((i) => i.code === "unsaved_changes");
    expect(issue?.blocking).toBe(false);
    expect(issues.every((i) => !i.blocking)).toBe(true);
  });

  it("flags an unreachable checkpoint", () => {
    const issues = runPreflight({
      graph: graph({
        triggers: [trigger],
        agents: [linkedAgent],
        humans: [{ id: "h1", x: 0, y: 0 }],
        edges: [wired],
      }),
      hasUnsavedChanges: false,
    });
    const issue = issues.find((i) => i.code === "node_unreachable" && i.node?.kind === "human");
    expect(issue?.node).toEqual({ kind: "human", id: "h1" });
  });
});

/**
 * The check auto-saves first and only then asks the engine for a verdict. If
 * that save fails, the check must not report "ready" — it would be vouching for
 * a definition the server never received, which is how a passing check was
 * followed by a run that died on an unsaved version.
 */
describe("preflightPasses", () => {
  const clean: PreflightIssue[] = [
    { code: "unsaved_changes", message: "Unsaved changes", node: null, blocking: false },
  ];

  it("passes when nothing blocking is present", () => {
    expect(preflightPasses(clean)).toBe(true);
  });

  it("does not pass when the pre-check save failed", () => {
    const withSaveFailure: PreflightIssue[] = [
      ...clean,
      {
        code: "save_failed",
        message: "Could not save before checking: Draft has newer changes.",
        node: null,
        blocking: true,
      },
    ];
    expect(preflightPasses(withSaveFailure)).toBe(false);
  });
});
