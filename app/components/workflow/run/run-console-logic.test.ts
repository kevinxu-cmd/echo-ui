import { createElement } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildConsoleLines,
  buildWaterfall,
  consoleNodeIds,
  filterWaterfall,
  filterConsoleLines,
  formatConsoleTime,
  type ConsoleLine,
} from "~/components/workflow/run/run-console-logic";
import { RunConsole } from "~/components/workflow/run/run-console";
import type { RunDetail, RunEvent, RunStepAction, RunStepDetail } from "~/lib/workflows.mappers";

// jsdom has no element scrolling; the follow hook calls scrollTo on mount.
Element.prototype.scrollTo = () => {};

let stepSeq = 0;

beforeEach(() => {
  stepSeq = 0;
});

function step(overrides: Partial<RunStepDetail> & Pick<RunStepDetail, "nodeId">): RunStepDetail {
  return {
    id: `step-${++stepSeq}`,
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

function runDetail(overrides: Partial<RunDetail> = {}): RunDetail {
  return {
    id: "run-1",
    workflowId: "wf-1",
    runNumber: 1,
    workflowName: "Test workflow",
    versionId: "ver-1",
    versionNumber: 1,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "manual",
    input: null,
    output: null,
    error: null,
    runError: null,
    durationMs: 3500,
    totalTokens: null,
    totalCost: null,
    createdBy: "user-1",
    createdByName: null,
    createdAt: 0,
    startedAt: 500,
    completedAt: 4000,
    steps: [],
    events: [],
    actions: [],
    ...overrides,
  };
}

function runEvent(overrides: Partial<RunEvent> & Pick<RunEvent, "id" | "kind">): RunEvent {
  return {
    actorId: null,
    actorName: null,
    nodeId: null,
    meta: {},
    createdAt: 0,
    ...overrides,
  };
}

function runAction(
  overrides: Partial<RunStepAction> & Pick<RunStepAction, "id" | "nodeId" | "toolName">,
): RunStepAction {
  return {
    stepId: "step-1",
    sequence: 0,
    callId: null,
    status: "succeeded",
    arguments: null,
    output: null,
    error: null,
    argumentsTruncated: false,
    outputTruncated: false,
    createdAt: 0,
    ...overrides,
  };
}

function line(overrides: Partial<ConsoleLine> & Pick<ConsoleLine, "id" | "text">): ConsoleLine {
  return { ts: null, kind: "step", level: "info", ...overrides };
}

const decisionJson = (decision: "approved" | "rejected", extra: Record<string, unknown> = {}) =>
  JSON.stringify({ decision, ...extra });

// ─────────────────────────────────────────────────────────────────────────────
// buildConsoleLines
// ─────────────────────────────────────────────────────────────────────────────

describe("buildConsoleLines - step lifecycle synthesis", () => {
  it("synthesizes a started/completed pair with stable ids and full completion text", () => {
    const lines = buildConsoleLines(
      null,
      [
        step({
          nodeId: "agent_1",
          agentName: "Researcher",
          loopIndex: 1,
          startedAt: 1000,
          completedAt: 2500,
          durationMs: 1500,
          tokenUsage: { promptTokens: 700, completionTokens: 500 },
        }),
      ],
      [],
      "running",
    );
    expect(lines).toEqual([
      {
        id: "step-1:started",
        ts: 1000,
        kind: "step",
        level: "info",
        nodeId: "agent_1",
        iteration: 1,
        text: "Researcher [it 1] started",
      },
      {
        id: "step-1:completed",
        ts: 2500,
        kind: "step",
        level: "info",
        nodeId: "agent_1",
        iteration: 1,
        text: "Researcher [it 1] -> succeeded - 1.5s - 1,200 tok",
      },
    ]);
  });

  it("omits missing parts and falls back to the node type when there is no agent name", () => {
    const lines = buildConsoleLines(
      null,
      [step({ nodeId: "agent_1", completedAt: 100 })],
      [],
      null,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0].text).toBe("Agent -> succeeded");
  });

  it("levels: failed is error; cancelled and rejected are warn", () => {
    const lines = buildConsoleLines(
      null,
      [
        step({ nodeId: "a", status: "failed", completedAt: 1 }),
        step({ nodeId: "b", status: "cancelled", completedAt: 2 }),
        step({ nodeId: "c", status: "rejected", completedAt: 3 }),
        step({ nodeId: "d", status: "succeeded", completedAt: 4 }),
      ],
      [],
      null,
    );
    expect(lines.map((l) => l.level)).toEqual(["error", "warn", "warn", "info"]);
  });

  it("emits no started line without startedAt and no completed line for live steps", () => {
    const lines = buildConsoleLines(
      null,
      [
        step({ nodeId: "running_1", status: "running", startedAt: 10 }),
        step({ nodeId: "pending_1", status: "pending" }),
      ],
      [],
      "running",
    );
    expect(lines).toHaveLength(1);
    expect(lines[0].id).toBe("step-1:started");
  });
});

describe("buildConsoleLines - governance decision lines", () => {
  it("replaces the plain started/completed pair with a requested -> decision spine", () => {
    const lines = buildConsoleLines(
      null,
      [
        step({
          nodeId: "checkpoint_1",
          nodeType: "checkpoint",
          status: "succeeded",
          startedAt: 100,
          completedAt: 900,
          outputData: decisionJson("approved", { decided_by: "user-9" }),
        }),
      ],
      [],
      "succeeded",
    );
    expect(lines.map((l) => l.id)).toEqual(["step-1:requested", "step-1:decision"]);
    expect(lines[0]).toMatchObject({
      kind: "governance",
      level: "info",
      nodeId: "checkpoint_1",
      ts: 100,
      text: 'approval requested "Checkpoint"',
    });
    expect(lines[1]).toMatchObject({
      kind: "governance",
      level: "info",
      nodeId: "checkpoint_1",
      ts: 900,
      text: 'approved "Checkpoint"',
    });
  });

  it("resolves the decider's display name through the run's creator", () => {
    const lines = buildConsoleLines(
      runDetail({ createdBy: "user-9", createdByName: "Ada Lovelace" }),
      [
        step({
          nodeId: "checkpoint_1",
          nodeType: "checkpoint",
          status: "succeeded",
          completedAt: 900,
          outputData: decisionJson("approved", { decided_by: "user-9" }),
        }),
      ],
      [],
      "succeeded",
    );
    const decision = lines.find((l) => l.id === "step-1:decision");
    expect(decision?.text).toBe('approved "Checkpoint" - by Ada Lovelace');
  });

  it("omits an unknown decider and appends a non-empty comment in quotes", () => {
    const lines = buildConsoleLines(
      null,
      [
        step({
          nodeId: "checkpoint_1",
          nodeType: "checkpoint",
          status: "rejected",
          completedAt: 900,
          outputData: decisionJson("rejected", { comment: "not good" }),
        }),
      ],
      [],
      "rejected",
    );
    expect(lines).toHaveLength(1);
    expect(lines[0].kind).toBe("governance");
    expect(lines[0].level).toBe("warn");
    expect(lines[0].text).toBe('rejected "Checkpoint" - "not good"');
  });

  it("does not append an empty comment", () => {
    const lines = buildConsoleLines(
      null,
      [
        step({
          nodeId: "checkpoint_1",
          nodeType: "checkpoint",
          completedAt: 900,
          outputData: decisionJson("approved", { comment: "", decided_by: "user-9" }),
        }),
      ],
      [],
      null,
    );
    expect(lines[0].text).toBe('approved "Checkpoint"');
  });

  it("emits an approval requested line for a reached but undecided checkpoint", () => {
    const lines = buildConsoleLines(
      null,
      [step({ nodeId: "checkpoint_1", nodeType: "checkpoint", status: "waiting", startedAt: 5 })],
      [],
      "waiting",
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      id: "step-1:requested",
      kind: "governance",
      level: "info",
      ts: 5,
      text: 'approval requested "Checkpoint"',
    });
  });

  it("emits no requested line for an unreached checkpoint", () => {
    const lines = buildConsoleLines(
      null,
      [step({ nodeId: "checkpoint_1", nodeType: "checkpoint", status: "pending" })],
      [],
      "running",
    );
    expect(lines).toHaveLength(0);
  });
});

describe("buildConsoleLines - run events (Slice B)", () => {
  it("prefers checkpoint_decision events over envelope parsing - no duplicate decision lines", () => {
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-1",
          kind: "checkpoint_decision",
          nodeId: "checkpoint_1",
          actorName: "Ada Lovelace",
          createdAt: 950,
          meta: { decision: "approved", comment: null },
        }),
      ],
    });
    const lines = buildConsoleLines(
      detail,
      [
        step({
          nodeId: "checkpoint_1",
          nodeType: "checkpoint",
          status: "succeeded",
          startedAt: 100,
          completedAt: 900,
          outputData: decisionJson("approved", { decided_by: "user-9" }),
        }),
      ],
      [],
      "succeeded",
    );
    // Requested line survives; the ONE decision line comes from the event
    // (event ts, resolved actor name), and the plain completion stays replaced.
    expect(lines.map((l) => l.id)).toEqual(["step-1:requested", "run-1:run-started", "ev-1:event", "run-1:run-completed"]);
    const decision = lines.find((l) => l.id === "ev-1:event")!;
    expect(decision).toMatchObject({
      ts: 950,
      kind: "governance",
      level: "info",
      nodeId: "checkpoint_1",
      text: 'approved "Checkpoint" - by Ada Lovelace',
    });
    expect(lines.filter((l) => l.text.includes("approved"))).toHaveLength(1);
    expect(lines.some((l) => l.text.includes("-> succeeded") && l.nodeId === "checkpoint_1")).toBe(false);
  });

  it("names an event's checkpoint with the canvas node name, like every other line", () => {
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-1",
          kind: "checkpoint_decision",
          nodeId: "checkpoint_1",
          actorName: "Ada Lovelace",
          createdAt: 950,
          meta: { decision: "approved" },
        }),
      ],
    });
    const lines = buildConsoleLines(
      detail,
      [
        step({
          nodeId: "checkpoint_1",
          nodeType: "checkpoint",
          status: "succeeded",
          startedAt: 100,
          completedAt: 900,
        }),
      ],
      [],
      "succeeded",
      new Map([["checkpoint_1", "Legal sign-off"]]),
    );
    // A checkpoint has no agentName, so without the map the event line printed
    // the raw node id while the step's own line printed the canvas name.
    expect(lines.find((l) => l.id === "ev-1:event")!.text).toBe(
      'approved "Legal sign-off" - by Ada Lovelace',
    );
    expect(lines.find((l) => l.id === "step-1:requested")!.text).toBe(
      'approval requested "Legal sign-off"',
    );
  });

  it("names a step_attempt_failed line the same way its step is named", () => {
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-1",
          kind: "step_attempt_failed",
          nodeId: "agent_1",
          createdAt: 400,
          meta: { attempt: 1, error: "provider exploded" },
        }),
      ],
    });
    const lines = buildConsoleLines(
      detail,
      [step({ nodeId: "agent_1", status: "succeeded", startedAt: 100, completedAt: 900 })],
      [],
      "succeeded",
      new Map([["agent_1", "Support Agent"]]),
    );
    expect(lines.find((l) => l.id === "ev-1:event")!.text).toBe(
      "Support Agent attempt 1 failed - provider exploded",
    );
  });

  it("suppresses the completion line only for the execution that was decided", () => {
    // One checkpoint node, executed twice (a loop body): the first decision
    // must not silence the second execution's own outcome line.
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-1",
          kind: "checkpoint_decision",
          nodeId: "checkpoint_1",
          actorName: "Ada Lovelace",
          createdAt: 300,
          meta: { decision: "approved" },
        }),
      ],
    });
    const lines = buildConsoleLines(
      detail,
      [
        step({
          id: "step-a",
          nodeId: "checkpoint_1",
          nodeType: "checkpoint",
          status: "succeeded",
          loopIndex: 0,
          startedAt: 100,
          completedAt: 200,
        }),
        step({
          id: "step-b",
          nodeId: "checkpoint_1",
          nodeType: "checkpoint",
          status: "succeeded",
          loopIndex: 1,
          startedAt: 400,
          completedAt: 500,
        }),
      ],
      [],
      "succeeded",
    );
    expect(lines.some((l) => l.id === "step-a:completed")).toBe(false);
    expect(lines.some((l) => l.id === "step-b:completed")).toBe(true);
  });

  it("attributes an event to the execution that was running when it happened", () => {
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-1",
          kind: "checkpoint_decision",
          nodeId: "checkpoint_1",
          actorName: "Ada Lovelace",
          createdAt: 450,
          meta: { decision: "approved" },
        }),
      ],
    });
    const lines = buildConsoleLines(
      detail,
      [
        step({
          id: "step-a",
          nodeId: "checkpoint_1",
          nodeType: "checkpoint",
          status: "succeeded",
          loopIndex: 0,
          startedAt: 100,
          completedAt: 200,
        }),
        step({
          id: "step-b",
          nodeId: "checkpoint_1",
          nodeType: "checkpoint",
          status: "succeeded",
          loopIndex: 1,
          startedAt: 400,
          completedAt: 500,
        }),
      ],
      [],
      "succeeded",
    );
    // The later execution's loop index, not the first execution's.
    expect(lines.find((l) => l.id === "ev-1:event")!.iteration).toBe(1);
  });

  it("resolves the event actor through actorName, then decidedByLabel on actorId", () => {
    const detail = runDetail({
      createdBy: "user-9",
      createdByName: "Ada Lovelace",
      events: [
        runEvent({
          id: "ev-1",
          kind: "checkpoint_decision",
          nodeId: "checkpoint_1",
          actorId: "user-9",
          actorName: null,
          createdAt: 950,
          meta: { decision: "rejected", comment: "not good" },
        }),
      ],
    });
    const lines = buildConsoleLines(
      detail,
      [step({ nodeId: "checkpoint_1", nodeType: "checkpoint", status: "rejected", completedAt: 900 })],
      [],
      "rejected",
    );
    const decision = lines.find((l) => l.id === "ev-1:event")!;
    expect(decision.level).toBe("warn");
    expect(decision.text).toBe('rejected "Checkpoint" - by Ada Lovelace - "not good"');
  });

  it("renders one action line per tool call, named by the calling step", () => {
    const detail = runDetail({
      actions: [
        runAction({ id: "act-1", nodeId: "agent_1", toolName: "send_email", createdAt: 1000 }),
        runAction({
          id: "act-2",
          nodeId: "agent_1",
          toolName: "execute_sql",
          status: "no_output",
          createdAt: 2000,
        }),
      ],
    });
    const lines = buildConsoleLines(
      detail,
      [step({ nodeId: "agent_1", agentName: "Researcher", startedAt: 0, completedAt: 3000 })],
      [],
      "succeeded",
    );
    const [first, second] = lines.filter((l) => l.id.startsWith("act-"));
    expect(first).toMatchObject({
      kind: "action",
      level: "info",
      nodeId: "agent_1",
      ts: 1000,
      text: "Researcher called send_email",
    });
    expect(second.text).toBe("Researcher called execute_sql - no output");
  });

  it("keeps tool calls in Audit and out of Errors, unless the call failed", () => {
    const detail = runDetail({
      actions: [
        runAction({ id: "act-1", nodeId: "agent_1", toolName: "send_email" }),
        runAction({ id: "act-2", nodeId: "agent_1", toolName: "execute_sql", status: "failed" }),
      ],
    });
    const lines = buildConsoleLines(detail, [], [], "succeeded");
    const filter = { nodeId: null, query: "" };

    // Audit is the accountable record: both calls belong to it.
    expect(
      filterConsoleLines(lines, { ...filter, tab: "governance" }).map((l) => l.id),
    ).toEqual(["act-1:action", "act-2:action"]);
    // A failed call IS a failure, so unlike governance it still reaches Errors.
    expect(filterConsoleLines(lines, { ...filter, tab: "errors" }).map((l) => l.id)).toEqual([
      "act-2:action",
    ]);
  });

  it("shows tool calls and human decisions together under Audit", () => {
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-1",
          kind: "checkpoint_decision",
          nodeId: "cp",
          actorName: "Ada",
          createdAt: 3000,
          meta: { decision: "approved", comment: null },
        }),
      ],
      actions: [
        runAction({ id: "act-1", nodeId: "agent_1", toolName: "send_email", createdAt: 1000 }),
      ],
    });
    const lines = buildConsoleLines(detail, [], [], "succeeded");
    const audit = filterConsoleLines(lines, { tab: "governance", nodeId: null, query: "" });
    // Ordered by clock, and the two kinds stay distinguishable.
    expect(audit.map((l) => [l.kind, l.id])).toEqual([
      ["action", "act-1:action"],
      ["governance", "ev-1:event"],
    ]);
  });

  it("renders checkpoint_file_uploaded as a governance line naming the file", () => {
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-1",
          kind: "checkpoint_file_uploaded",
          nodeId: "upload_1",
          actorName: "Ada",
          createdAt: 1000,
          meta: { filename: "report.pdf", content_type: "application/pdf" },
        }),
      ],
    });
    const lines = buildConsoleLines(detail, [], [], "running");
    const uploaded = lines.find((l) => l.id === "ev-1:event")!;
    expect(uploaded).toMatchObject({
      kind: "governance",
      level: "info",
      nodeId: "upload_1",
      text: 'uploaded report.pdf to "Checkpoint" - by Ada',
    });
    // Governance, never an error: the Errors tab must not claim it.
    const filter = { nodeId: null, query: "" };
    expect(filterConsoleLines(lines, { ...filter, tab: "errors" })).toEqual([]);
    expect(filterConsoleLines(lines, { ...filter, tab: "governance" })).toHaveLength(1);
  });

  it("falls back when a file-upload event carries no usable filename", () => {
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-1",
          kind: "checkpoint_file_uploaded",
          nodeId: "upload_1",
          actorName: "Ada",
          createdAt: 1000,
          meta: { content_type: "application/pdf" },
        }),
      ],
    });
    const lines = buildConsoleLines(detail, [], [], "running");
    expect(lines.find((l) => l.id === "ev-1:event")!.text).toBe(
      'uploaded a file to "Checkpoint" - by Ada',
    );
  });

  it("renders a governance info line for checkpoint_rerun with singular/plural steps", () => {
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-1",
          kind: "checkpoint_rerun",
          nodeId: "checkpoint_1",
          actorName: "Ada",
          createdAt: 1000,
          meta: { node_ids: ["a", "b"], discarded: 2 },
        }),
        runEvent({
          id: "ev-2",
          kind: "checkpoint_rerun",
          nodeId: "checkpoint_1",
          actorName: "Ada",
          createdAt: 2000,
          meta: { node_ids: ["a"], discarded: 1 },
        }),
      ],
    });
    const lines = buildConsoleLines(detail, [], [], "running");
    const [plural, singular] = lines.filter((l) => l.id.startsWith("ev-"));
    expect(plural).toMatchObject({
      kind: "governance",
      level: "info",
      nodeId: "checkpoint_1",
      text: "re-ran 2 upstream steps - prior outputs discarded - by Ada",
    });
    expect(singular.text).toBe("re-ran 1 upstream step - prior outputs discarded - by Ada");
  });

  it("renders run_cancelled as a governance warn line, excluded from Errors", () => {
    const detail = runDetail({
      events: [runEvent({ id: "ev-1", kind: "run_cancelled", actorName: "Ada", createdAt: 100 })],
    });
    const lines = buildConsoleLines(detail, [], [], "cancelled");
    const cancelled = lines.find((l) => l.id === "ev-1:event")!;
    expect(cancelled).toMatchObject({ kind: "governance", level: "warn", text: "run cancelled - by Ada" });
    expect(
      filterConsoleLines([cancelled], { tab: "errors", nodeId: null, query: "" }),
    ).toEqual([]);
  });

  it("renders run_retried as a governance info line without the new run's id", () => {
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-1",
          kind: "run_retried",
          actorName: "Ada",
          createdAt: 100,
          meta: { mode: "resume", new_run_id: "abcd1234-0000-0000-0000-000000000000" },
        }),
      ],
    });
    const lines = buildConsoleLines(detail, [], [], "failed");
    expect(lines.find((l) => l.id === "ev-1:event")).toMatchObject({
      kind: "governance",
      level: "info",
      text: "retried (resume) - by Ada",
    });
  });

  it("renders run_enqueued as run telemetry, never governance", () => {
    const detail = runDetail({
      startedAt: null,
      completedAt: null,
      status: "pending",
      durationMs: null,
      events: [
        runEvent({ id: "ev-1", kind: "run_enqueued", createdAt: 100, meta: { task_id: "t-1" } }),
      ],
    });
    const lines = buildConsoleLines(detail, [], [], "pending");
    const enqueued = lines.find((l) => l.id === "ev-1:event")!;
    expect(enqueued).toMatchObject({ kind: "run", level: "info", text: "queued to worker" });
    expect(
      filterConsoleLines(lines, { tab: "governance", nodeId: null, query: "" }),
    ).toEqual([]);
  });

  it("orders event lines with everything else by ts", () => {
    const detail = runDetail({
      startedAt: null,
      completedAt: null,
      status: "running",
      durationMs: null,
      events: [
        runEvent({ id: "ev-2", kind: "run_cancelled", actorName: "Ada", createdAt: 250 }),
        runEvent({ id: "ev-1", kind: "run_enqueued", createdAt: 10 }),
      ],
    });
    const lines = buildConsoleLines(
      detail,
      [step({ nodeId: "a", startedAt: 100, completedAt: 200, durationMs: 100 })],
      [],
      "running",
    );
    expect(lines.map((l) => l.id)).toEqual([
      "ev-1:event",
      "step-1:started",
      "step-1:completed",
      "ev-2:event",
    ]);
  });

  it("renders step_attempt_failed as an error-level step line, never governance", () => {
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-1",
          kind: "step_attempt_failed",
          nodeId: "agent_1",
          createdAt: 1200,
          meta: { attempt: 1, error: "rate limited", loop_index: null },
        }),
      ],
    });
    const lines = buildConsoleLines(
      detail,
      [step({ nodeId: "agent_1", agentName: "Researcher", startedAt: 1000, completedAt: 2000 })],
      [],
      "succeeded",
    );
    const attempt = lines.find((l) => l.id === "ev-1:event")!;
    expect(attempt).toMatchObject({
      ts: 1200,
      kind: "step",
      level: "error",
      nodeId: "agent_1",
      iteration: null,
      text: "Researcher attempt 1 failed - rate limited",
    });
    const filter = { nodeId: null, query: "" };
    expect(filterConsoleLines(lines, { ...filter, tab: "errors" }).map((l) => l.id)).toEqual([
      "ev-1:event",
    ]);
    expect(filterConsoleLines(lines, { ...filter, tab: "governance" })).toEqual([]);
  });

  it("tags the iteration from meta and falls back to a generic label when no step matches", () => {
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-1",
          kind: "step_attempt_failed",
          nodeId: "agent_9",
          createdAt: 1200,
          meta: { attempt: 2, error: "boom", loop_index: 3 },
        }),
      ],
    });
    const lines = buildConsoleLines(detail, [], [], "running");
    expect(lines.find((l) => l.id === "ev-1:event")).toMatchObject({
      iteration: 3,
      text: "Step [it 3] attempt 2 failed - boom",
    });
  });

  it("degrades gracefully when the attempt meta is missing or malformed", () => {
    const detail = runDetail({
      events: [
        runEvent({ id: "ev-1", kind: "step_attempt_failed", nodeId: "agent_1", createdAt: 10 }),
        runEvent({
          id: "ev-2",
          kind: "step_attempt_failed",
          nodeId: "agent_1",
          createdAt: 20,
          meta: { attempt: "two", error: "" },
        }),
      ],
    });
    const lines = buildConsoleLines(detail, [], [], "running");
    expect(lines.find((l) => l.id === "ev-1:event")?.text).toBe("Step attempt failed");
    expect(lines.find((l) => l.id === "ev-2:event")?.text).toBe("Step attempt failed");
  });

  it("adds attempt lines to the step's own outcome line rather than replacing it", () => {
    const detail = runDetail({
      events: [
        runEvent({
          id: "ev-2",
          kind: "step_attempt_failed",
          nodeId: "agent_1",
          createdAt: 1500,
          meta: { attempt: 2, error: "timeout" },
        }),
        runEvent({
          id: "ev-1",
          kind: "step_attempt_failed",
          nodeId: "agent_1",
          createdAt: 1200,
          meta: { attempt: 1, error: "rate limited" },
        }),
      ],
      startedAt: null,
      completedAt: null,
      status: "running",
      durationMs: null,
    });
    const lines = buildConsoleLines(
      detail,
      [
        step({
          nodeId: "agent_1",
          startedAt: 1000,
          completedAt: 2000,
          durationMs: 1000,
          status: "succeeded",
        }),
      ],
      [],
      "running",
    );
    expect(lines.map((l) => l.id)).toEqual([
      "step-1:started",
      "ev-1:event",
      "ev-2:event",
      "step-1:completed",
    ]);
    expect(lines.find((l) => l.id === "step-1:completed")?.text).toBe(
      "Agent -> succeeded - 1.0s",
    );
  });

  it("ignores unknown event kinds from newer backends", () => {
    const detail = runDetail({
      events: [runEvent({ id: "ev-1", kind: "something_new", createdAt: 100 })],
    });
    const lines = buildConsoleLines(detail, [], [], "running");
    expect(lines.some((l) => l.id === "ev-1:event")).toBe(false);
  });
});

describe("buildConsoleLines - run boundary lines and stream notes", () => {
  it("synthesizes run started/completed lines from the detail record", () => {
    const lines = buildConsoleLines(runDetail(), [], [], "succeeded");
    expect(lines).toEqual([
      { id: "run-1:run-started", ts: 500, kind: "run", level: "info", text: "run started" },
      {
        id: "run-1:run-completed",
        ts: 4000,
        kind: "run",
        level: "info",
        text: "run -> succeeded - 3.5s",
      },
    ]);
  });

  it("appends the structured error message and error level to a failed run line", () => {
    const lines = buildConsoleLines(
      runDetail({
        status: "failed",
        durationMs: null,
        runError: { type: "AgentError", message: "boom", sourceNodeId: "agent_1" },
      }),
      [],
      [],
      "failed",
    );
    expect(lines[1]).toMatchObject({ level: "error", text: "run -> failed - boom" });
  });

  it("skips run synthesis when stream notes already carry run transitions", () => {
    const lines = buildConsoleLines(
      runDetail(),
      [],
      [{ id: "note-1", ts: 4000, kind: "run", level: "info", text: "run succeeded" }],
      "succeeded",
    );
    expect(lines.map((l) => l.id)).toEqual(["note-1"]);
  });

  it("merges stream notes preserving kind and level", () => {
    const lines = buildConsoleLines(
      null,
      [],
      [
        { id: "note-1", ts: 10, kind: "stream", level: "warn", text: "stream reconnecting" },
        { id: "note-2", ts: 20, kind: "run", level: "error", text: "run failed" },
      ],
      null,
    );
    expect(lines.map((l) => [l.kind, l.level])).toEqual([
      ["stream", "warn"],
      ["run", "error"],
    ]);
  });
});

describe("buildConsoleLines - ordering", () => {
  it("sorts ts asc with null ts last", () => {
    const lines = buildConsoleLines(
      null,
      [
        // Terminal but never timestamped (pre-refetch live data): both lines null-ts.
        step({ nodeId: "late", status: "failed" }),
        step({ nodeId: "second", startedAt: 200, completedAt: 300, durationMs: 100 }),
        step({ nodeId: "first", startedAt: 50, completedAt: 60, durationMs: 10 }),
      ],
      [{ id: "note-1", ts: 250, kind: "stream", level: "info", text: "midway note" }],
      "failed",
    );
    expect(lines.map((l) => l.ts)).toEqual([50, 60, 200, 250, 300, null]);
  });

  it("keeps insertion order on ts ties (stable)", () => {
    const lines = buildConsoleLines(
      null,
      [
        step({ nodeId: "a", status: "running", startedAt: 100 }),
        step({ nodeId: "b", status: "running", startedAt: 100 }),
      ],
      [{ id: "note-1", ts: 100, kind: "stream", level: "info", text: "same instant" }],
      "running",
    );
    expect(lines.map((l) => l.id)).toEqual(["step-1:started", "step-2:started", "note-1"]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// filterConsoleLines
// ─────────────────────────────────────────────────────────────────────────────

describe("filterConsoleLines", () => {
  const fixture: ConsoleLine[] = [
    line({ id: "l1", text: "agent_1 started", nodeId: "agent_1" }),
    line({ id: "l2", text: "agent_1 -> failed", nodeId: "agent_1", level: "error" }),
    // Artificial error-level governance line: the errors tab must still exclude it.
    line({ id: "l3", text: 'rejected "checkpoint_1" - by unknown', kind: "governance", level: "error", nodeId: "checkpoint_1" }),
    line({ id: "l4", text: "run -> failed", kind: "run", level: "error" }),
    line({ id: "l5", text: "stream reconnecting", kind: "stream", level: "warn" }),
  ];
  const all = { tab: "all" as const, nodeId: null, query: "" };

  it("errors tab keeps only error-level lines and always excludes governance", () => {
    expect(filterConsoleLines(fixture, { ...all, tab: "errors" }).map((l) => l.id)).toEqual([
      "l2",
      "l4",
    ]);
  });

  it("governance tab keeps only governance lines", () => {
    expect(filterConsoleLines(fixture, { ...all, tab: "governance" }).map((l) => l.id)).toEqual([
      "l3",
    ]);
  });

  it("node filter drops other nodes and node-less run/stream lines", () => {
    expect(filterConsoleLines(fixture, { ...all, nodeId: "agent_1" }).map((l) => l.id)).toEqual([
      "l1",
      "l2",
    ]);
  });

  it("query is a case-insensitive substring on text and composes with the tab", () => {
    expect(filterConsoleLines(fixture, { ...all, query: "RECONNECT" }).map((l) => l.id)).toEqual([
      "l5",
    ]);
    expect(
      filterConsoleLines(fixture, { ...all, tab: "errors", query: "run" }).map((l) => l.id),
    ).toEqual(["l4"]);
  });

  it("blank query matches everything", () => {
    expect(filterConsoleLines(fixture, { ...all, query: "   " })).toHaveLength(fixture.length);
  });
});

describe("consoleNodeIds", () => {
  it("returns distinct node ids in first-seen order", () => {
    const ids = consoleNodeIds([
      line({ id: "l1", text: "x", nodeId: "b" }),
      line({ id: "l2", text: "x", nodeId: "a" }),
      line({ id: "l3", text: "x", nodeId: "b" }),
      line({ id: "l4", text: "x" }),
    ]);
    expect(ids).toEqual(["b", "a"]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// buildWaterfall
// ─────────────────────────────────────────────────────────────────────────────

describe("buildWaterfall", () => {
  it("normalizes rows to the [min startedAt, max completedAt] window, startedAt asc", () => {
    const { rows, windowMs } = buildWaterfall(
      [
        step({ nodeId: "b", agentName: "Writer", startedAt: 2000, completedAt: 2600 }),
        step({ nodeId: "a", startedAt: 1000, completedAt: 2000 }),
      ],
      runDetail(),
    );
    expect(windowMs).toBe(1600);
    expect(rows.map((r) => r.ref.nodeId)).toEqual(["a", "b"]);
    expect(rows[0]).toMatchObject({ startMs: 0, durationMs: 1000, label: "Agent" });
    expect(rows[1]).toMatchObject({ startMs: 1000, durationMs: 600, label: "Writer" });
    expect(rows[0].ref).toEqual({ runId: "run-1", nodeId: "a", iteration: null });
  });

  it("derives the end from durationMs when completedAt is missing", () => {
    const { rows, windowMs } = buildWaterfall(
      [step({ nodeId: "a", startedAt: 100, durationMs: 500 })],
      runDetail(),
    );
    expect(windowMs).toBe(500);
    expect(rows[0].durationMs).toBe(500);
  });

  it("extends an open-ended execution to the window end", () => {
    const { rows } = buildWaterfall(
      [
        step({ nodeId: "a", startedAt: 0, completedAt: 1000 }),
        step({ nodeId: "b", status: "cancelled", startedAt: 400 }),
      ],
      runDetail(),
    );
    expect(rows[1]).toMatchObject({ startMs: 400, durationMs: 600 });
  });

  it("excludes steps that never started", () => {
    const { rows } = buildWaterfall(
      [step({ nodeId: "a", startedAt: 0, completedAt: 10 }), step({ nodeId: "never" })],
      runDetail(),
    );
    expect(rows.map((r) => r.ref.nodeId)).toEqual(["a"]);
  });

  it("compresses checkpoint wait spans and waiting steps, never plain agent spans", () => {
    const { rows } = buildWaterfall(
      [
        step({ nodeId: "agent_1", startedAt: 0, completedAt: 10 }),
        step({ nodeId: "checkpoint_1", nodeType: "checkpoint", startedAt: 10, completedAt: 5000 }),
        step({ nodeId: "agent_2", status: "waiting", startedAt: 5000, completedAt: 5010 }),
      ],
      runDetail(),
    );
    expect(rows.map((r) => r.compressed)).toEqual([false, true, true]);
  });

  it("carries loop iterations into ref and label", () => {
    const { rows } = buildWaterfall(
      [step({ nodeId: "agent_1", loopIndex: 2, startedAt: 0, completedAt: 5 })],
      runDetail(),
    );
    expect(rows[0].ref.iteration).toBe(2);
    expect(rows[0].label).toBe("Agent [it 2]");
  });

  it("extends the live window (and the in-flight step) to nowMs", () => {
    const { rows, windowMs } = buildWaterfall(
      [
        step({ nodeId: "a", startedAt: 0, completedAt: 1000, durationMs: 1000 }),
        step({ nodeId: "b", status: "running", startedAt: 1000 }),
      ],
      runDetail(),
      4000,
    );
    expect(windowMs).toBe(4000);
    expect(rows[1]).toMatchObject({ startMs: 1000, durationMs: 3000 });
  });

  it("never shrinks the window when nowMs precedes recorded activity", () => {
    const { rows, windowMs } = buildWaterfall(
      [step({ nodeId: "a", startedAt: 1000, completedAt: 5000 })],
      runDetail(),
      2000,
    );
    expect(windowMs).toBe(4000);
    expect(rows[0].durationMs).toBe(4000);
  });

  it("returns an empty model when nothing is timed", () => {
    const empty = { rows: [], windowMs: 0, axisSpan: 0, breaks: [] };
    expect(buildWaterfall([step({ nodeId: "a" })], null)).toEqual(empty);
    expect(buildWaterfall([], null)).toEqual(empty);
  });

  it("leaves the axis alone when a run never waited on a person", () => {
    const { axisSpan, breaks, rows, windowMs } = buildWaterfall(
      [
        step({ nodeId: "a", startedAt: 0, completedAt: 1000 }),
        step({ nodeId: "b", startedAt: 1000, completedAt: 3000 }),
      ],
      runDetail(),
    );
    expect(breaks).toEqual([]);
    expect(axisSpan).toBe(windowMs);
    expect(rows.map((r) => [r.axisStart, r.axisWidth])).toEqual([
      [0, 1000],
      [1000, 2000],
    ]);
  });

  it("collapses a human wait out of the axis so the real work stays readable", () => {
    // The shape that broke the old linear axis: ~55s of work, then an approval
    // that sat for eight days. Linearly, every work bar is 0.008% of the track.
    const { rows, breaks, axisSpan, windowMs } = buildWaterfall(
      [
        step({ nodeId: "a1", startedAt: 0, completedAt: 25_000 }),
        step({ nodeId: "a2", startedAt: 25_000, completedAt: 55_000 }),
        step({
          nodeId: "cp",
          nodeType: "checkpoint",
          status: "cancelled",
          startedAt: 55_000,
          completedAt: 688_675_000,
        }),
      ],
      runDetail(),
    );

    expect(windowMs).toBe(688_675_000);
    // Real numbers are untouched - only the drawn axis compresses.
    expect(rows.map((r) => [r.startMs, r.durationMs])).toEqual([
      [0, 25_000],
      [25_000, 30_000],
      [55_000, 688_620_000],
    ]);

    expect(breaks).toHaveLength(1);
    expect(breaks[0].realMs).toBe(688_620_000);
    // One break takes exactly its share; the 55s of work keeps the other 94%.
    expect(breaks[0].axisWidth / axisSpan).toBeCloseTo(0.06, 5);
    expect(rows[1].axisWidth / axisSpan).toBeCloseTo((30_000 / 55_000) * 0.94, 5);
    // The wait row IS its break - same left edge, same width.
    expect(rows[2].axisStart).toBeCloseTo(breaks[0].axisStart, 5);
    expect(rows[2].axisWidth).toBeCloseTo(breaks[0].axisWidth, 5);
  });

  it("keeps the width a wait genuinely needed when real work ran alongside it", () => {
    // A checkpoint overlapped end to end by an agent is not dead time - collapsing
    // it would drag the agent's bar down with it.
    const { breaks, rows, axisSpan } = buildWaterfall(
      [
        step({ nodeId: "cp", nodeType: "checkpoint", startedAt: 0, completedAt: 1000 }),
        step({ nodeId: "a1", startedAt: 0, completedAt: 1000 }),
      ],
      runDetail(),
    );
    expect(breaks).toEqual([]);
    expect(axisSpan).toBe(1000);
    expect(rows.map((r) => r.axisWidth)).toEqual([1000, 1000]);
  });

  it("collapses only the uncovered tail of a partly overlapped wait", () => {
    const { breaks } = buildWaterfall(
      [
        step({ nodeId: "cp", nodeType: "checkpoint", startedAt: 0, completedAt: 10_000 }),
        step({ nodeId: "a1", startedAt: 0, completedAt: 2000 }),
      ],
      runDetail(),
    );
    expect(breaks).toHaveLength(1);
    expect(breaks[0].realMs).toBe(8000);
  });

  it("caps the axis several breaks can take between them", () => {
    const steps = [step({ nodeId: "a0", startedAt: 0, completedAt: 1000 })];
    for (let i = 0; i < 10; i++) {
      const base = 1000 + i * 100_000;
      steps.push(
        step({ nodeId: `cp${i}`, nodeType: "checkpoint", startedAt: base, completedAt: base + 99_000 }),
        step({ nodeId: `a${i + 1}`, startedAt: base + 99_000, completedAt: base + 100_000 }),
      );
    }
    const { breaks, axisSpan } = buildWaterfall(steps, runDetail());
    expect(breaks).toHaveLength(10);
    const taken = breaks.reduce((sum, brk) => sum + brk.axisWidth, 0);
    expect(taken / axisSpan).toBeCloseTo(0.3, 5);
  });

  it("still draws an axis for a run that did nothing but wait", () => {
    const { axisSpan, breaks, rows } = buildWaterfall(
      [step({ nodeId: "cp", nodeType: "checkpoint", startedAt: 0, completedAt: 900_000 })],
      runDetail(),
    );
    expect(axisSpan).toBeGreaterThan(0);
    expect(breaks).toHaveLength(1);
    expect(rows[0].axisWidth).toBe(axisSpan);
  });
});

describe("filterWaterfall", () => {
  const built = () =>
    buildWaterfall(
      [
        step({ nodeId: "agent_1", agentName: "Researcher", startedAt: 0, completedAt: 1000 }),
        step({ nodeId: "agent_2", status: "failed", startedAt: 1000, completedAt: 1400 }),
        step({ nodeId: "cp", nodeType: "checkpoint", startedAt: 1400, completedAt: 900_000 }),
      ],
      runDetail(),
    );
  const ALL = { tab: "all", nodeId: null, query: "" } as const;

  it("keeps only failed steps under Errors - a clean run's timeline goes empty", () => {
    const errors = { ...ALL, tab: "errors" } as const;
    expect(filterWaterfall(built(), errors).rows.map((r) => r.ref.nodeId)).toEqual(["agent_2"]);

    const clean = buildWaterfall(
      [step({ nodeId: "agent_1", startedAt: 0, completedAt: 1000 })],
      runDetail(),
    );
    expect(filterWaterfall(clean, errors).rows).toEqual([]);
  });

  it("keeps nodes that made tool calls under Audit, beside the wait spans", () => {
    // Audit accounts for machine side effects too, so the node that called a
    // tool earns a row even though no human touched it.
    const governance = { ...ALL, tab: "governance" } as const;
    const rows = filterWaterfall(built(), governance, new Set(["agent_1"])).rows;
    expect(rows.map((r) => r.ref.nodeId)).toEqual(["agent_1", "cp"]);
  });

  it("keeps only the human wait spans under Audit", () => {
    // Governance has no execution of its own, so the timeline narrows to the
    // rows a human acted on. Without the filter the tab falls through and
    // silently draws every step, which reads as "no filter applied".
    const governance = { ...ALL, tab: "governance" } as const;
    expect(filterWaterfall(built(), governance).rows.map((r) => r.ref.nodeId)).toEqual(["cp"]);
  });

  it("treats cancelled and rejected as warnings, exactly as the console does", () => {
    const w = buildWaterfall(
      [
        step({ nodeId: "a", status: "cancelled", startedAt: 0, completedAt: 10 }),
        step({ nodeId: "b", status: "rejected", startedAt: 10, completedAt: 20 }),
      ],
      runDetail(),
    );
    expect(filterWaterfall(w, { ...ALL, tab: "errors" }).rows).toEqual([]);
  });

  it("applies the node filter and the search box to rows", () => {
    expect(
      filterWaterfall(built(), { ...ALL, nodeId: "cp" }).rows.map((r) => r.ref.nodeId),
    ).toEqual(["cp"]);
    expect(filterWaterfall(built(), { ...ALL, query: "resear" }).rows.map((r) => r.label)).toEqual([
      "Researcher",
    ]);
  });

  it("leaves the axis and its breaks alone so survivors keep their real position", () => {
    const w = built();
    const filtered = filterWaterfall(w, { ...ALL, tab: "errors" });
    expect(filtered.axisSpan).toBe(w.axisSpan);
    expect(filtered.windowMs).toBe(w.windowMs);
    expect(filtered.breaks).toEqual(w.breaks);
    expect(filtered.rows[0].axisStart).toBe(w.rows[1].axisStart);
  });
});

describe("formatConsoleTime", () => {
  it("renders HH:MM:SS with zero padding in the given zone", () => {
    expect(formatConsoleTime(Date.UTC(2026, 0, 1, 9, 5, 3), "UTC")).toBe("09:05:03");
    expect(formatConsoleTime(Date.UTC(2026, 0, 1, 16, 5, 3), "Asia/Taipei")).toBe("00:05:03");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// RunConsole (DOM) - lives here because this is the slice's single test file.
// ─────────────────────────────────────────────────────────────────────────────

type RunConsoleProps = Parameters<typeof RunConsole>[0];

function renderConsole(overrides: Partial<RunConsoleProps> = {}) {
  const props: RunConsoleProps = {
    detail: null,
    steps: [],
    status: null,
    streamNotes: [],
    onSelectNode: () => {},
    collapsed: false,
    onToggleCollapsed: () => {},
    ...overrides,
  };
  return render(createElement(RunConsole, props));
}

const domSteps = () => [
  step({ nodeId: "agent_1", agentName: "Researcher", startedAt: 1000, completedAt: 2000, durationMs: 1000 }),
  step({ nodeId: "agent_2", status: "failed", startedAt: 2000, completedAt: 2400, durationMs: 400 }),
  step({
    nodeId: "checkpoint_1",
    nodeType: "checkpoint",
    startedAt: 2400,
    completedAt: 9000,
    outputData: decisionJson("approved", { decided_by: "user-9" }),
  }),
];

describe("RunConsole (DOM)", () => {
  it("shows the empty state when there are no lines", () => {
    renderConsole();
    expect(screen.getByText("No activity yet.")).toBeInTheDocument();
  });

  it("Errors filter keeps failed lines and excludes governance lines", () => {
    renderConsole({ steps: domSteps(), status: "succeeded" });
    fireEvent.click(screen.getByRole("button", { name: "Errors" }));
    expect(screen.getByText("Agent -> failed - 400ms")).toBeInTheDocument();
    expect(screen.queryByText('approved "Checkpoint"')).not.toBeInTheDocument();
  });

  it("search narrows lines case-insensitively", () => {
    renderConsole({ steps: domSteps(), status: "succeeded" });
    fireEvent.change(screen.getByLabelText("Search console"), { target: { value: "RESEARCHER" } });
    expect(screen.getByText("Researcher started")).toBeInTheDocument();
    expect(screen.queryByText("Agent -> failed - 400ms")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search console"), { target: { value: "no such line" } });
    expect(screen.getByText("No lines match the current filters.")).toBeInTheDocument();
  });

  it("keeps Timeline available while the run is live, with no disabled copy", () => {
    renderConsole({ steps: domSteps(), status: "running", detail: runDetail({ status: "running" }) });
    const timeline = screen.getByRole("radio", { name: "Timeline" });
    expect(timeline).toBeEnabled();
    expect(screen.getByRole("radio", { name: "Console" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(timeline);
    expect(timeline).toHaveAttribute("aria-checked", "true");
    // The in-flight run's recorded steps still draw real rows.
    expect(screen.getByText("Researcher")).toBeInTheDocument();
    expect(screen.queryByText("Researcher started")).not.toBeInTheDocument();
  });

  it("switches to the waterfall for a terminal run, with waits marked as axis breaks", () => {
    renderConsole({ steps: domSteps(), status: "succeeded", detail: runDetail() });
    fireEvent.click(screen.getByRole("radio", { name: "Timeline" }));
    expect(screen.getByRole("radio", { name: "Timeline" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Researcher")).toBeInTheDocument();
    expect(screen.getByText("wait time collapsed")).toBeInTheDocument();
    expect(screen.queryByText("Researcher started")).not.toBeInTheDocument();
  });

  it("keeps the failed step on the timeline under Errors", () => {
    renderConsole({ steps: domSteps(), status: "failed", detail: runDetail({ status: "failed" }) });
    fireEvent.click(screen.getByRole("radio", { name: "Timeline" }));
    fireEvent.click(screen.getByRole("button", { name: "Errors" }));
    expect(screen.getByText("Agent")).toBeInTheDocument();
    expect(screen.queryByText("Researcher")).not.toBeInTheDocument();
  });

  it("clicking a console line selects its node", () => {
    const onSelectNode = vi.fn();
    renderConsole({ steps: domSteps(), status: "succeeded", onSelectNode });
    fireEvent.click(screen.getByText('approved "Checkpoint"'));
    expect(onSelectNode).toHaveBeenCalledWith("checkpoint_1");
  });

  it("collapsed renders the header only and flips the chevron affordance", () => {
    const onToggleCollapsed = vi.fn();
    renderConsole({ steps: domSteps(), status: "succeeded", collapsed: true, onToggleCollapsed });
    expect(screen.queryByText("Researcher started")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Expand console" }));
    expect(onToggleCollapsed).toHaveBeenCalledTimes(1);
  });
});
