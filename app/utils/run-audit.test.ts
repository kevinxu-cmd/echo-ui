import { describe, expect, it } from "vitest";

import type {
  RunDetail,
  RunEvent,
  RunStepAction,
  RunStepDetail,
} from "~/lib/workflows.mappers";
import {
  auditEntries,
  auditEntryFromAction,
  auditEntrySentence,
  stepRecords,
  auditEntryFromEvent,
  auditRows,
  entriesByStep,
  runScopedEntries,
  stepSubtitle,
} from "./run-audit";

const T0 = 1_756_304_282_000;

function step(over: Partial<RunStepDetail> & { id: string }): RunStepDetail {
  return {
    nodeId: over.id,
    nodeType: "agent",
    agentId: null,
    agentName: null,
    model: null,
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
    startedAt: T0,
    completedAt: T0 + 1_000,
    durationMs: 1_000,
    ...over,
  };
}

function event(over: Partial<RunEvent> & { id: string; kind: string }): RunEvent {
  return {
    actorId: null,
    actorName: null,
    nodeId: null,
    meta: {},
    createdAt: T0,
    ...over,
  };
}

function action(over: Partial<RunStepAction> & { id: string }): RunStepAction {
  return {
    stepId: null,
    nodeId: "a",
    sequence: 0,
    toolName: "search_docs",
    callId: null,
    status: "succeeded",
    arguments: null,
    output: null,
    error: null,
    argumentsTruncated: false,
    outputTruncated: false,
    createdAt: T0,
    ...over,
  };
}

function run(over: Partial<RunDetail> = {}): RunDetail {
  return {
    id: "run-1",
    workflowId: "wf-1",
    workflowName: "Support Escalation",
    runNumber: 12,
    versionId: "v-1",
    versionNumber: 4,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "webhook",
    input: null,
    output: null,
    error: null,
    runError: null,
    durationMs: 3_000,
    totalTokens: null,
    totalCost: null,
    createdBy: "user-1",
    createdByName: "Dana W.",
    createdAt: T0,
    startedAt: T0,
    completedAt: T0 + 3_000,
    steps: [],
    events: [],
    actions: [],
    ...over,
  };
}

describe("auditEntryFromEvent", () => {
  const owner = { createdBy: "user-1", createdByName: "Dana W." };

  it("reads a checkpoint decision, with the reviewer's comment as the note", () => {
    const entry = auditEntryFromEvent(
      event({
        id: "e1",
        kind: "checkpoint_decision",
        nodeId: "review",
        actorName: "Sam P.",
        meta: { decision: "rejected", comment: "wrong customer" },
      }),
      owner,
    );
    expect(entry).toMatchObject({
      kind: "decision",
      label: "rejected",
      actor: "Sam P.",
      note: "wrong customer",
      tone: "warn",
      nodeId: "review",
    });
  });

  it("drops a decision event whose meta carries no decision", () => {
    expect(
      auditEntryFromEvent(event({ id: "e1", kind: "checkpoint_decision", meta: {} }), owner),
    ).toBeNull();
  });

  it.each([
    ["user-1", "Dana W."],
    ["user-9", null],
  ])("names actor %s as %s", (actorId, actor) => {
    expect(auditEntryFromEvent(event({ id: "e1", kind: "run_cancelled", actorId }), owner)?.actor).toBe(actor);
  });

  it("gives a machine record no actor", () => {
    const entry = auditEntryFromEvent(
      event({ id: "e1", kind: "step_attempt_failed", nodeId: "a", meta: { attempt: 2 } }),
      owner,
    );
    expect(entry).toMatchObject({ kind: "attempt", label: "attempt 2 failed", actor: null, note: null, tone: "error" });
  });

  it.each([
    [["a", "b"], "re-ran 2 upstream steps"],
    [["a"], "re-ran 1 upstream step"],
  ])("counts the steps rerun %j discarded", (nodeIds, label) => {
    const entry = auditEntryFromEvent(event({ id: "e1", kind: "checkpoint_rerun", meta: { node_ids: nodeIds } }), owner);
    expect(entry).toMatchObject({ label, note: "prior outputs discarded" });
  });

  it("shows an unrecognised kind rather than dropping the row", () => {
    const entry = auditEntryFromEvent(event({ id: "e1", kind: "something_new" }), owner);
    expect(entry?.label).toBe("something_new");
  });
});

describe("auditEntryFromAction", () => {
  it.each([
    [{ toolName: "send_email" }, { kind: "action", label: "send_email()", actor: null, tone: "neutral" }],
    [{ status: "no_output" }, { note: "no output", tone: "warn" }],
    [{ status: "failed", error: "429 rate limited" }, { note: "429 rate limited", tone: "error" }],
  ] as [Partial<RunStepAction>, object][])("reads %j", (over, expected) => {
    expect(auditEntryFromAction(action({ id: "a1", ...over }))).toMatchObject(expected);
  });
});

describe("auditEntrySentence", () => {
  it("reads what happened, who did it and the detail they left", () => {
    const entry = auditEntryFromAction(action({ id: "a1", toolName: "send_email" }));
    expect(auditEntrySentence(entry)).toBe("send_email()");
    expect(
      auditEntrySentence({
        ...entry,
        kind: "decision",
        label: "approved",
        actor: "Dana",
        note: "Looks fine.",
      }),
    ).toBe("Approved by Dana: Looks fine.");
  });
});

describe("auditEntries", () => {
  it("merges events and tool calls into one time-ordered list", () => {
    const entries = auditEntries(
      run({
        events: [event({ id: "e1", kind: "run_cancelled", createdAt: T0 + 500 })],
        actions: [
          action({ id: "a2", toolName: "second", createdAt: T0 + 900 }),
          action({ id: "a1", toolName: "first", createdAt: T0 + 100 }),
        ],
      }),
    );
    expect(entries.map((e) => e.label)).toEqual(["first()", "run cancelled", "second()"]);
  });
});

describe("runScopedEntries", () => {
  it("keeps the facts about the run and drops the ones about a node", () => {
    const entries = runScopedEntries(
      run({
        events: [
          event({ id: "e1", kind: "run_enqueued" }),
          event({ id: "e2", kind: "checkpoint_decision", nodeId: "review", meta: { decision: "approved" } }),
          event({ id: "e3", kind: "run_cancelled", createdAt: T0 + 10 }),
          event({ id: "e4", kind: "checkpoint_rerun", nodeId: "review", meta: { node_ids: ["a"] }, createdAt: T0 + 20 }),
        ],
        actions: [action({ id: "a1" })],
      }),
    );
    expect(entries.map((e) => e.label)).toEqual(["run queued", "run cancelled", "re-ran 1 upstream step"]);
  });
});

describe("entriesByStep", () => {
  it("files a tool call under the step it names", () => {
    const byStep = entriesByStep(
      run({
        steps: [step({ id: "s1", nodeId: "a" })],
        actions: [action({ id: "a1", stepId: "s1", nodeId: "a" })],
      }),
    );
    expect(byStep.get("s1")?.map((e) => e.label)).toEqual(["search_docs()"]);
  });

  it("files a node-scoped event under the execution that was running", () => {
    const byStep = entriesByStep(
      run({
        steps: [
          step({ id: "s1", nodeId: "loop", loopIndex: 0, startedAt: T0, completedAt: T0 + 100 }),
          step({ id: "s2", nodeId: "loop", loopIndex: 1, startedAt: T0 + 200, completedAt: T0 + 300 }),
        ],
        events: [
          event({ id: "e1", kind: "step_attempt_failed", nodeId: "loop", createdAt: T0 + 250 }),
        ],
      }),
    );
    expect(byStep.get("s1")).toBeUndefined();
    expect(byStep.get("s2")).toHaveLength(1);
  });

  it.each([null, "gone"])("resolves a call with step id %s through its node", (stepId) => {
    const byStep = entriesByStep(
      run({
        steps: [step({ id: "s1", nodeId: "a" })],
        actions: [action({ id: "a1", stepId, nodeId: "a", createdAt: T0 + 10 })],
      }),
    );
    expect(byStep.get("s1")).toHaveLength(1);
  });

  it("never files a run-scoped event under a step", () => {
    const byStep = entriesByStep(
      run({
        steps: [step({ id: "s1", nodeId: "a" })],
        events: [event({ id: "e1", kind: "run_cancelled", nodeId: "a" })],
      }),
    );
    expect(byStep.size).toBe(0);
  });
});

describe("stepRecords", () => {
  const governed = run({
    steps: [
      step({ id: "s-lookup", nodeId: "lookup" }),
      step({ id: "s-gate", nodeId: "gate", nodeType: "checkpoint", startedAt: T0 + 1_000 }),
    ],
    actions: [
      action({ id: "t2", stepId: "s-lookup", nodeId: "lookup", sequence: 1, toolName: "get_shipment" }),
      action({ id: "t1", stepId: "s-lookup", nodeId: "lookup", sequence: 0, toolName: "get_order" }),
      action({ id: "t3", stepId: "s-gate", nodeId: "gate" }),
    ],
    events: [
      event({
        id: "e1",
        kind: "step_attempt_failed",
        nodeId: "lookup",
        meta: { attempt: 1, error: "timeout" },
        createdAt: T0 + 500,
      }),
      event({
        id: "e2",
        kind: "checkpoint_decision",
        nodeId: "gate",
        actorId: "user-9",
        actorName: "Priya N.",
        meta: { decision: "rejected" },
        createdAt: T0 + 1_500,
      }),
      event({
        id: "e3",
        kind: "checkpoint_decision",
        nodeId: "gate",
        actorId: "user-9",
        actorName: "Priya N.",
        meta: { decision: "approved" },
        createdAt: T0 + 2_500,
      }),
    ],
  });

  it("gives a step its own tool calls in order and its earlier failed attempts", () => {
    const records = stepRecords(governed, "s-lookup");
    expect(records.actions.map((a) => a.toolName)).toEqual(["get_order", "get_shipment"]);
    expect(records.failedAttempts).toMatchObject([{ label: "attempt 1 failed", note: "timeout" }]);
  });

  it("resolves the decider to a name, and lets the last decision stand", () => {
    expect(stepRecords(governed, "s-gate").decision).toMatchObject({
      label: "approved",
      actor: "Priya N.",
    });
  });

  it("has nothing for a step that recorded nothing", () => {
    expect(stepRecords(governed, "missing")).toEqual({
      actions: [],
      decision: null,
      failedAttempts: [],
    });
  });
});

describe("auditRows", () => {
  it("opens with the queue event and closes with the cancel", () => {
    const rows = auditRows(
      run({
        steps: [
          step({ id: "s1", nodeId: "a", startedAt: T0 + 100 }),
          step({ id: "s2", nodeId: "b", startedAt: T0 + 400 }),
        ],
        events: [
          event({ id: "e1", kind: "run_enqueued", createdAt: T0 }),
          event({ id: "e2", kind: "run_cancelled", createdAt: T0 + 900 }),
        ],
      }),
      new Set(),
    );
    expect(
      rows.map((r) => (r.type === "event" ? r.entry.label : r.step.id)),
    ).toEqual(["run queued", "s1", "s2", "run cancelled"]);
  });

  it("lands a cancel between the step it interrupted and the one that never ran", () => {
    const rows = auditRows(
      run({
        steps: [
          step({ id: "s1", nodeId: "a", startedAt: T0 }),
          step({ id: "s2", nodeId: "b", startedAt: T0 + 800 }),
        ],
        events: [event({ id: "e1", kind: "run_cancelled", createdAt: T0 + 400 })],
      }),
      new Set(),
    );
    expect(
      rows.map((r) => (r.type === "event" ? r.entry.label : r.step.id)),
    ).toEqual(["s1", "run cancelled", "s2"]);
  });

  it("never lets an unstarted step displace an event", () => {
    const rows = auditRows(
      run({
        steps: [step({ id: "s1", nodeId: "a", status: "pending", startedAt: null, completedAt: null })],
        events: [event({ id: "e1", kind: "run_cancelled", createdAt: T0 + 400 })],
      }),
      new Set(),
    );
    expect(rows.map((r) => r.type)).toEqual(["step", "event"]);
  });

  it("collapses a loop under one header row and keys expanded rows uniquely", () => {
    const steps = [
      step({ id: "s1", nodeId: "loop", loopIndex: 0 }),
      step({ id: "s2", nodeId: "loop", loopIndex: 1 }),
    ];
    expect(auditRows(run({ steps }), new Set())).toHaveLength(1);
    const expanded = auditRows(run({ steps }), new Set(["loop"]));
    expect(expanded).toHaveLength(3);
    expect(new Set(expanded.map((r) => r.key)).size).toBe(3);
  });
});

describe("stepSubtitle", () => {
  it.each([
    [{ model: "gpt-4o" }, "Triage", "gpt-4o"],
    [{ agentName: "Site Surveyor" }, "Triage", "Site Surveyor"],
    [{ agentName: "Site Surveyor" }, "Site Surveyor", null],
    [{ agentName: " Site Surveyor " }, "site surveyor", null],
    [{ id: "trigger_weekly" }, "trigger_weekly", null],
  ] as [Partial<RunStepDetail>, string, string | null][])("%j labelled %s -> %s", (over, label, subtitle) => {
    expect(stepSubtitle(step({ id: "a", ...over }), label)).toBe(subtitle);
  });
});
