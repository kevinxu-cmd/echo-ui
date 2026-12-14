import { render, screen, within } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";

import type { RunEvent, RunStepAction, RunStepDetail, RunSummary } from "~/lib/workflows.mappers";
import { RunTimelinePanel } from "./run-timeline-panel";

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
    startedAt: null,
    completedAt: null,
    durationMs: null,
    ...over,
  };
}

function event(id: string, kind: string, at: number, over: Partial<RunEvent> = {}): RunEvent {
  return {
    id,
    kind,
    actorId: null,
    actorName: null,
    nodeId: null,
    meta: {},
    createdAt: T0 + at,
    ...over,
  };
}

function toolCall(id: string, nodeId: string, toolName: string): RunStepAction {
  return {
    id,
    stepId: nodeId,
    nodeId,
    sequence: 0,
    toolName,
    callId: null,
    status: "succeeded",
    arguments: null,
    output: null,
    error: null,
    argumentsTruncated: false,
    outputTruncated: false,
    createdAt: T0 + 400,
  };
}

const RUN: RunSummary = {
  id: "run-1",
  workflowId: "wf-1",
  workflowName: "Support escalation",
  runNumber: 12,
  versionNumber: 1,
  sourceDraftId: "draft-1",
  sourceDraftVersionId: "draft-version-3",
  status: "succeeded",
  triggerType: "manual",
  input: null,
  nodeCount: 3,
  succeededCount: 3,
  failedCount: 0,
  durationMs: 900,
  totalTokens: 1200,
  totalCost: 0.004,
  createdBy: "u1",
  createdByName: "Jordan",
  createdAt: T0,
  startedAt: T0,
  completedAt: T0 + 900,
};

function panel(props: Partial<Parameters<typeof RunTimelinePanel>[0]> = {}) {
  const Stub = createRoutesStub([
    {
      path: "/audit-logs/workflows",
      Component: () => (
        <RunTimelinePanel
          run={RUN}
          steps={[]}
          nodeNames={new Map()}
          loading={false}
          error={null}
          loadedAtMs={T0 + 900}
          timeZone="UTC"
          {...props}
        />
      ),
    },
    { path: "/audit-logs/workflows/run/:runId", Component: () => <p>run detail</p> },
  ]);
  return render(<Stub initialEntries={["/audit-logs/workflows"]} />);
}

describe("RunTimelinePanel", () => {
  it("names the run from the row rather than waiting on the step fetch", () => {
    panel({ loading: true });

    expect(screen.getByRole("link", { name: "Support escalation" })).toHaveAttribute(
      "href",
      "/audit-logs/workflows/run/run-1",
    );
    expect(screen.getByText("run #12")).toBeInTheDocument();
    expect(screen.getByText("manual")).toBeInTheDocument();
    expect(screen.getByText("Loading steps…")).toBeInTheDocument();
  });

  it("draws one lane per step, in the order the engine ran them", () => {
    panel({
      steps: [
        step({ id: "classify", startedAt: T0, completedAt: T0 + 400, durationMs: 400 }),
        step({ id: "notify", startedAt: T0 + 400, completedAt: T0 + 900, durationMs: 500 }),
      ],
      nodeNames: new Map([
        ["classify", "Classify ticket"],
        ["notify", "Notify owner"],
      ]),
    });

    const lanes = screen.getAllByRole("button");
    expect(lanes.map((el) => el.getAttribute("aria-label"))).toEqual([
      "Classify ticket, Succeeded, 400ms",
      "Notify owner, Succeeded, 500ms",
    ]);
  });

  it("folds a loop into one lane carrying its iteration count and worst status", () => {
    panel({
      steps: [
        step({
          id: "l0",
          nodeId: "retry",
          loopIndex: 0,
          startedAt: T0,
          completedAt: T0 + 300,
          durationMs: 300,
        }),
        step({
          id: "l1",
          nodeId: "retry",
          loopIndex: 1,
          status: "failed",
          startedAt: T0 + 300,
          completedAt: T0 + 900,
          durationMs: 600,
        }),
      ],
      nodeNames: new Map([["retry", "Retry lookup"]]),
    });

    expect(
      screen.getByRole("button", { name: "Retry lookup ×2, Failed, 900ms" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Succeeded/ })).not.toBeInTheDocument();
  });

  it("still names a step the engine has not timed, with a dash for its duration", () => {
    panel({
      steps: [
        step({ id: "classify", startedAt: T0, completedAt: T0 + 400, durationMs: 400 }),
        step({ id: "queued", status: "pending" }),
      ],
      nodeNames: new Map([
        ["classify", "Classify ticket"],
        ["queued", "Notify owner"],
      ]),
    });

    expect(
      screen.getByRole("button", { name: "Notify owner, Pending, -" }),
    ).toBeInTheDocument();
  });

  it("rules the axis in whole increments between the two endpoints", () => {
    panel({
      steps: [
        step({ id: "classify", startedAt: T0, completedAt: T0 + 400, durationMs: 400 }),
        step({ id: "notify", startedAt: T0 + 400, completedAt: T0 + 900, durationMs: 500 }),
      ],
      nodeNames: new Map([
        ["classify", "Classify ticket"],
        ["notify", "Notify owner"],
      ]),
    });

    const axis = screen.getByLabelText("Time axis");
    expect(within(axis).getAllByText(/.+/).map((el) => el.textContent)).toEqual([
      "0s",
      "200ms",
      "400ms",
      "600ms",
      "900ms",
    ]);
  });

  it("sizes increments to the visible track, not to a wait that dwarfs it", () => {
    panel({
      run: { ...RUN, startedAt: T0, completedAt: T0 + 258_600 },
      steps: [
        step({ id: "a", startedAt: T0, completedAt: T0 + 6_600, durationMs: 6_600 }),
        step({
          id: "gate",
          nodeType: "checkpoint",
          startedAt: T0 + 6_600,
          completedAt: T0 + 258_600,
          durationMs: 252_000,
        }),
      ],
      nodeNames: new Map([
        ["a", "Classify ticket"],
        ["gate", "Human approval"],
      ]),
    });

    const axis = screen.getByLabelText("Time axis");
    expect(within(axis).getAllByText(/.+/).map((el) => el.textContent)).toEqual([
      "0s",
      "2s",
      "4s",
      "6s",
      "4m 19s",
    ]);
  });

  it("rules nothing it cannot fit, rather than crowding the endpoints", () => {
    panel({
      run: { ...RUN, startedAt: T0, completedAt: T0 + 2 },
      steps: [step({ id: "blip", startedAt: T0, completedAt: T0 + 2, durationMs: 2 })],
      nodeNames: new Map([["blip", "Blip"]]),
    });

    const axis = screen.getByLabelText("Time axis");
    expect(within(axis).getAllByText(/.+/).map((el) => el.textContent)).toEqual([
      "0s",
      "1ms",
      "2ms",
    ]);
  });

  it("draws a run still in flight up to now, and says so on the axis", () => {
    panel({
      run: { ...RUN, status: "running", completedAt: null, durationMs: null },
      nowMs: T0 + 12_400,
      steps: [
        step({ id: "classify", startedAt: T0, completedAt: T0 + 2_400, durationMs: 2_400 }),
        step({ id: "draft", status: "running", startedAt: T0 + 2_400 }),
      ],
      nodeNames: new Map([
        ["classify", "Classify ticket"],
        ["draft", "Draft reply"],
      ]),
    });

    const axis = screen.getByLabelText("Time axis");
    expect(within(axis).getByText("Now")).toBeInTheDocument();
    expect(within(axis).getByText("12.4s")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Draft reply, Running, 10.0s" })).toBeInTheDocument();
  });

  it("has no Now marker on a run that finished", () => {
    panel({
      steps: [step({ id: "classify", startedAt: T0, completedAt: T0 + 400, durationMs: 400 })],
    });

    expect(screen.queryByText("Now")).not.toBeInTheDocument();
  });

  describe("with the run's records", () => {
    const records = {
      steps: [
        step({ id: "lookup", startedAt: T0, completedAt: T0 + 400, durationMs: 400 }),
        step({
          id: "gate",
          nodeType: "checkpoint",
          startedAt: T0 + 400,
          completedAt: T0 + 900,
          durationMs: 500,
        }),
      ],
      nodeNames: new Map([
        ["lookup", "Look up the order"],
        ["gate", "Manager approval"],
      ]),
      actions: [toolCall("t1", "lookup", "get_order"), toolCall("t2", "lookup", "get_shipment")],
      events: [
        event("e0", "run_enqueued", 0),
        event("e1", "step_attempt_failed", 200, { nodeId: "lookup", meta: { attempt: 1 } }),
        event("e2", "checkpoint_decision", 890, {
          nodeId: "gate",
          actorName: "Dana Whitfield",
          meta: { decision: "approved" },
        }),
      ],
    };

    it("says what happened inside each step, on the lane it happened in", () => {
      panel(records);

      expect(screen.getAllByRole("button").map((el) => el.getAttribute("aria-label"))).toEqual([
        "Look up the order, Succeeded, 400ms, 2 tool calls, Attempt 1 failed",
        "Manager approval, Succeeded, 500ms, Approved by Dana Whitfield",
      ]);
    });

    it("counts them in the header, so a run reads as eventful before it is opened", () => {
      panel(records);

      expect(screen.getByText("2 tool calls")).toBeInTheDocument();
      expect(screen.getByText("1 decision")).toBeInTheDocument();
      expect(screen.getByText("1 failed attempt")).toBeInTheDocument();
    });

    it("does not mark the queueing every run shares", () => {
      panel({ ...records, events: [event("e0", "run_enqueued", 0)] });

      expect(screen.queryByTitle(/queued/i)).not.toBeInTheDocument();
      expect(screen.queryByText("Recorded event")).not.toBeInTheDocument();
    });
  });

  it("says so instead of drawing an empty band when the run has no time window", () => {
    panel({
      run: { ...RUN, startedAt: null, completedAt: null },
      steps: [step({ id: "queued", status: "pending" })],
    });

    expect(screen.getByText("This run recorded no step timings.")).toBeInTheDocument();
  });

  it("surfaces a fetch error in place of the band", () => {
    panel({ error: "Could not reach the API." });

    expect(screen.getByText("Could not reach the API.")).toBeInTheDocument();
  });

  it("has nothing to preview when the list is empty", () => {
    panel({ run: null });

    expect(screen.getByRole("heading", { name: "No runs" })).toBeInTheDocument();
    expect(screen.getByText("No run to display.")).toBeInTheDocument();
  });
});
