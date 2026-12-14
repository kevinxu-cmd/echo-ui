import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import type { RunStepAction, RunStepDetail } from "~/lib/workflows.mappers";
import type { AuditEntry } from "~/utils/run-audit";
import { RunStepPanel } from "./run-step-panel";

const STEP: RunStepDetail = {
  id: "step-2",
  nodeId: "triage",
  nodeType: "agent",
  agentId: "agent-1",
  agentName: "Support Triage",
  status: "succeeded",
  inputData: '{"ticket": 41}',
  outputData: '{"verdict": "refund"}',
  model: "gpt-4o",
  routedTo: null,
  loopIndex: null,
  attempt: 1,
  error: null,
  tokenUsage: { promptTokens: 1200, completionTokens: 340 },
  cost: 0.0123,
  driftScore: null,
  driftFsmState: null,
  startedAt: Date.UTC(2026, 7, 28, 12, 0, 0),
  completedAt: Date.UTC(2026, 7, 28, 12, 0, 4),
  durationMs: 4000,
};

function setup(overrides: Partial<Parameters<typeof RunStepPanel>[0]> = {}) {
  const onClose = vi.fn();
  const onPrevious = vi.fn();
  const onNext = vi.fn();
  const props = {
    open: true,
    step: STEP,
    position: 2,
    total: 5,
    canWrite: true,
    onClose,
    onPrevious,
    onNext,
    hasPrevious: true,
    hasNext: true,
    timeZone: "UTC",
    ...overrides,
  };
  render(
    <MemoryRouter>
      <div className="relative">
        <RunStepPanel {...props} />
      </div>
    </MemoryRouter>,
  );
  return { onClose, onPrevious, onNext };
}

describe("RunStepPanel", () => {
  it("hands off to the node and the agent the step ran, like View chat does", () => {
    setup({
      editLinks: {
        node: "/workflow/wf-1?edit=1&node=triage",
        agent: "/agent-library/agent-1?edit=1",
      },
    });
    expect(screen.getByRole("link", { name: "Edit node" })).toHaveAttribute(
      "href",
      "/workflow/wf-1?edit=1&node=triage",
    );
    expect(screen.getByRole("link", { name: "Edit agent" })).toHaveAttribute(
      "href",
      "/agent-library/agent-1?edit=1",
    );
  });

  it("names the model the step ran on, never the agent, under the model label", () => {
    setup();
    const model = screen.getByText("Model").parentElement as HTMLElement;
    expect(model).toHaveTextContent("gpt-4o");
    expect(model).not.toHaveTextContent("Support Triage");
  });

  it("says why payloads are missing when the reader cannot write to the workflow", () => {
    setup({ canWrite: false });
    expect(screen.getByText(/Payloads are redacted for your role/)).toBeInTheDocument();
  });

  it("walks steps with the arrow keys and the header arrows", () => {
    const { onPrevious, onNext } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(onPrevious).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("disables, without hiding, the arrow that would run off the start of the run", () => {
    const { onPrevious, onNext } = setup({ hasPrevious: false });
    const prev = screen.getByRole("button", { name: "Previous" });
    expect(prev).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(prev);
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(onPrevious).not.toHaveBeenCalled();
    const next = screen.getByRole("button", { name: "Next" });
    expect(next).not.toHaveAttribute("aria-disabled");
    fireEvent.click(next);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("disables, without hiding, the arrow that would run off the end of the run", () => {
    const { onPrevious, onNext } = setup({ hasNext: false });
    const next = screen.getByRole("button", { name: "Next" });
    expect(next).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(next);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(onNext).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(onPrevious).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape and on the header X", () => {
    const { onClose } = setup();
    fireEvent.click(screen.getByRole("button", { name: /close/i }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("reads a condition's routes by node name", () => {
    setup({
      step: {
        ...STEP,
        nodeType: "condition",
        agentName: null,
        nodeId: "route",
        routedTo: ["review-policy", "notify"],
      },
      nodeNames: new Map([
        ["review-policy", "Policy review"],
        ["notify", "Notify"],
      ]),
    });
    expect(screen.getByText("Routing")).toBeInTheDocument();
    expect(screen.getByText("Routed to").parentElement).toHaveTextContent("Policy review, Notify");
  });

  it("reads a condition that picked no route as stopped", () => {
    setup({ step: { ...STEP, nodeType: "condition", agentName: null, nodeId: "route", routedTo: [] } });
    expect(screen.getByText("Routed to").parentElement).toHaveTextContent("Stopped");
  });

  it("counts a loop's collected items on the payload they are a count of", () => {
    setup({
      step: {
        ...STEP,
        nodeType: "loop",
        agentName: null,
        nodeId: "per-invoice",
        outputData: JSON.stringify(["CN-7710", "CN-7711"]),
      },
    });
    expect(screen.getByText("· 2 items")).toBeInTheDocument();
  });

  it("discloses the decision and comment, never the raw decider id", () => {
    setup({
      step: {
        ...STEP,
        nodeType: "checkpoint",
        outputData: JSON.stringify({
          decision: "approved",
          decided_by: "5b1e6c2a-0000-4000-8000-000000000009",
          comment: "Refund is within policy.",
        }),
      },
    });
    expect(screen.getByText("Decision")).toBeInTheDocument();
    expect(screen.getByText("Refund is within policy.")).toBeInTheDocument();
    expect(screen.getByText(/^approved · waited/)).toBeInTheDocument();
  });

  it("keeps the loop iteration tag on a step that has one", () => {
    setup({ step: { ...STEP, loopIndex: 2 } });
    expect(screen.getByText("[3]")).toBeInTheDocument();
  });

  it("prints an error where the reader is already looking", () => {
    setup({ step: { ...STEP, status: "failed", error: "TimeoutError: upstream took 30s" } });
    expect(screen.getByText("Error")).toBeInTheDocument();
    expect(screen.getByText("TimeoutError: upstream took 30s")).toBeInTheDocument();
  });
  describe("with the step's records", () => {
    const call = (id: string, toolName: string, over: Partial<RunStepAction> = {}): RunStepAction => ({
      id,
      stepId: STEP.id,
      nodeId: STEP.nodeId,
      sequence: 0,
      toolName,
      callId: null,
      status: "succeeded",
      arguments: '{"order": 8812}',
      output: null,
      error: null,
      argumentsTruncated: false,
      outputTruncated: false,
      createdAt: 0,
      ...over,
    });
    const entry = (over: Partial<AuditEntry>): AuditEntry => ({
      id: "event:e1",
      kind: "attempt",
      atMs: 0,
      nodeId: STEP.nodeId,
      stepId: null,
      label: "attempt 1 failed",
      actor: null,
      note: null,
      tone: "error",
      ...over,
    });

    it("lists the tools the agent reached for, with what went in", () => {
      setup({
        records: {
          actions: [call("t1", "get_order"), call("t2", "get_shipment")],
          decision: null,
          failedAttempts: [],
        },
      });

      expect(screen.getByText("Tool calls · 2")).toBeInTheDocument();
      expect(screen.getByText("get_order")).toBeInTheDocument();
      expect(screen.getByText("get_shipment")).toBeInTheDocument();
      expect(screen.getAllByText("Arguments")).toHaveLength(2);
    });

    it("keeps the fact of a call but not its payload for a redacted viewer", () => {
      setup({
        canWrite: false,
        records: { actions: [call("t1", "get_order")], decision: null, failedAttempts: [] },
      });

      expect(screen.getByText("get_order")).toBeInTheDocument();
      expect(screen.queryByText("Arguments")).not.toBeInTheDocument();
    });

    it("says why each earlier attempt failed", () => {
      setup({
        records: {
          actions: [],
          decision: null,
          failedAttempts: [entry({ note: "timeout calling carrier" })],
        },
      });

      expect(screen.getByText("Failed attempts")).toBeInTheDocument();
      expect(screen.getByText("timeout calling carrier")).toBeInTheDocument();
    });

    it("names the decider from the decision event, not the id in the step's output", () => {
      setup({
        step: {
          ...STEP,
          nodeType: "checkpoint",
          outputData: JSON.stringify({
            decision: "approved",
            decided_by: "5b1e6c2a-0000-4000-8000-000000000009",
          }),
        },
        records: {
          actions: [],
          decision: entry({ kind: "decision", label: "approved", actor: "Priya N.", tone: "neutral" }),
          failedAttempts: [],
        },
      });

      expect(screen.getByText(/approved by Priya N\./)).toBeInTheDocument();
      expect(screen.queryByText(/approved by 5b1e6c2a/)).not.toBeInTheDocument();
    });
  });
});
