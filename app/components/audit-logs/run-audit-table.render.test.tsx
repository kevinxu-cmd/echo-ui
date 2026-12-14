import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type {
  RunDetail,
  RunEvent,
  RunStepAction,
  RunStepDetail,
} from "~/lib/workflows.mappers";
import { RunAuditTable } from "./run-audit-table";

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
  return { actorId: null, actorName: null, nodeId: null, meta: {}, createdAt: T0, ...over };
}

function action(over: Partial<RunStepAction> & { id: string }): RunStepAction {
  return {
    stepId: null,
    nodeId: "triage",
    sequence: 0,
    toolName: "search_docs",
    callId: null,
    status: "succeeded",
    arguments: null,
    output: null,
    error: null,
    argumentsTruncated: false,
    outputTruncated: false,
    createdAt: T0 + 200,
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
    steps: [step({ id: "triage", agentName: "Triage" })],
    events: [],
    actions: [],
    ...over,
  };
}

function setup(detail: RunDetail) {
  return render(
    <RunAuditTable run={detail} selectedStepId={null} onSelectStep={vi.fn()} />,
  );
}

describe("RunAuditTable", () => {
  it("labels a nameless step by its type, never its node id", () => {
    setup(run({ steps: [step({ id: "7d3e9a10-0000-4000-8000-00000000000a" })] }));
    expect(screen.queryByText(/7d3e9a10/)).not.toBeInTheDocument();
  });

  it("says so when the run recorded no steps", () => {
    setup(run({ steps: [] }));
    expect(screen.getByText("No steps recorded yet")).toBeInTheDocument();
  });

  it("hides a step's records until it is expanded", async () => {
    const user = userEvent.setup();
    setup(run({ actions: [action({ id: "a1", stepId: "triage" })] }));

    expect(screen.queryByText("search_docs()")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Show what Triage recorded/ }));
    expect(screen.getByText("search_docs()")).toBeInTheDocument();
  });

  it("opens every step at once, then closes them again", async () => {
    const user = userEvent.setup();
    setup(
      run({
        steps: [step({ id: "triage", agentName: "Triage" }), step({ id: "draft", agentName: "Draft" })],
        actions: [
          action({ id: "a1", stepId: "triage", nodeId: "triage", toolName: "search_docs" }),
          action({ id: "a2", stepId: "draft", nodeId: "draft", toolName: "send_email" }),
        ],
      }),
    );

    await user.click(screen.getByRole("button", { name: "Expand every step" }));
    expect(screen.getByText("search_docs()")).toBeInTheDocument();
    expect(screen.getByText("send_email()")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Collapse every step" }));
    expect(screen.queryByText("search_docs()")).not.toBeInTheDocument();
  });

  it("shows a run-scoped event inline without expanding anything", () => {
    setup(
      run({
        events: [event({ id: "e1", kind: "run_cancelled", actorName: "Jordan R.", createdAt: T0 + 2_000 })],
      }),
    );
    expect(screen.getByText("run cancelled")).toBeInTheDocument();
    expect(screen.getByText("Jordan R.")).toBeInTheDocument();
  });

  it("names the person who decided a checkpoint", async () => {
    const user = userEvent.setup();
    setup(
      run({
        steps: [step({ id: "review", nodeType: "checkpoint" })],
        events: [
          event({
            id: "e1",
            kind: "checkpoint_decision",
            nodeId: "review",
            actorName: "Sam P.",
            createdAt: T0 + 500,
            meta: { decision: "approved", comment: "looks right" },
          }),
        ],
      }),
    );

    await user.click(screen.getByRole("button", { name: /Show what Checkpoint recorded/ }));
    expect(screen.getByText("approved")).toBeInTheDocument();
    expect(screen.getByText("Sam P.")).toBeInTheDocument();
    expect(screen.getByText("looks right")).toBeInTheDocument();
  });

  it("gives a machine record no actor", async () => {
    const user = userEvent.setup();
    setup(
      run({
        events: [
          event({
            id: "e1",
            kind: "step_attempt_failed",
            nodeId: "triage",
            createdAt: T0 + 300,
            meta: { attempt: 1 },
          }),
        ],
      }),
    );

    await user.click(screen.getByRole("button", { name: /Show what Triage recorded/ }));
    expect(screen.getByText("attempt 1 failed")).toBeInTheDocument();
    expect(screen.queryByText("Dana W.")).not.toBeInTheDocument();
  });

  it("times a record from the run's start, not as a duration", async () => {
    const user = userEvent.setup();
    setup(
      run({
        events: [
          event({
            id: "e1",
            kind: "step_attempt_failed",
            nodeId: "triage",
            meta: { attempt: 1 },
            createdAt: T0 + 200,
          }),
        ],
      }),
    );

    await user.click(screen.getByRole("button", { name: /Show what Triage recorded/ }));
    expect(screen.getByText("+200ms")).toBeInTheDocument();
  });

  it("orders a step's tool calls instead of timing them", async () => {
    const user = userEvent.setup();
    setup(
      run({
        actions: [
          action({ id: "a1", stepId: "triage", toolName: "get_order", createdAt: T0 + 900 }),
          action({ id: "a2", stepId: "triage", toolName: "get_shipment", createdAt: T0 + 900 }),
        ],
      }),
    );

    await user.click(screen.getByRole("button", { name: /Show what Triage recorded/ }));
    expect(screen.getByText("call 1")).toBeInTheDocument();
    expect(screen.getByText("call 2")).toBeInTheDocument();
    expect(screen.queryByText("+900ms")).not.toBeInTheDocument();
  });

  it("reaches a loop iteration's records once the loop is open", async () => {
    const user = userEvent.setup();
    setup(
      run({
        steps: [
          step({ id: "s1", nodeId: "loop", agentName: "Looper", loopIndex: 0, startedAt: T0, completedAt: T0 + 100 }),
          step({ id: "s2", nodeId: "loop", agentName: "Looper", loopIndex: 1, startedAt: T0 + 200, completedAt: T0 + 300 }),
        ],
        actions: [action({ id: "a1", nodeId: "loop", stepId: "s2", createdAt: T0 + 250 })],
      }),
    );

    await user.click(screen.getByRole("button", { name: "Expand iterations" }));
    await user.click(screen.getByRole("button", { name: /Show what Looper recorded/ }));
    expect(screen.getByText("search_docs()")).toBeInTheDocument();
  });

  it("selects a step when its row is clicked", async () => {
    const user = userEvent.setup();
    const onSelectStep = vi.fn();
    render(
      <RunAuditTable run={run()} selectedStepId={null} onSelectStep={onSelectStep} />,
    );

    await user.click(screen.getByRole("button", { name: "Open step Triage" }));
    expect(onSelectStep).toHaveBeenCalledWith(expect.objectContaining({ id: "triage" }));
  });

  it("expanding a step does not select it", async () => {
    const user = userEvent.setup();
    const onSelectStep = vi.fn();
    render(
      <RunAuditTable
        run={run({ actions: [action({ id: "a1", stepId: "triage" })] })}
        selectedStepId={null}
        onSelectStep={onSelectStep}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Show what Triage recorded/ }));
    expect(onSelectStep).not.toHaveBeenCalled();
  });

  it("puts a step's records directly under it", async () => {
    const user = userEvent.setup();
    const { container } = setup(
      run({
        steps: [step({ id: "triage", agentName: "Triage" }), step({ id: "draft", agentName: "Draft", startedAt: T0 + 2_000 })],
        actions: [action({ id: "a1", stepId: "triage" })],
      }),
    );

    await user.click(screen.getByRole("button", { name: /Show what Triage recorded/ }));
    const text = container.textContent ?? "";
    expect(text.indexOf("search_docs()")).toBeGreaterThan(text.indexOf("Triage"));
    expect(text.indexOf("search_docs()")).toBeLessThan(text.indexOf("Draft"));
  });

  it("reads a bar's duration and cost beside it, and opens its card from the bar", async () => {
    const user = userEvent.setup();
    const onSelectStep = vi.fn();
    render(
      <RunAuditTable
        run={run({
          steps: [
            step({
              id: "triage",
              agentName: "Triage",
              model: "claude-sonnet-5-5",
              cost: 0.12,
              durationMs: 6_900,
              completedAt: T0 + 6_900,
              tokenUsage: { promptTokens: 1_200, completionTokens: 340 },
              inputData: "Sort the ticket",
            }),
          ],
          completedAt: T0 + 7_000,
          actions: [action({ id: "a1", stepId: "triage" })],
        })}
        selectedStepId={null}
        onSelectStep={onSelectStep}
      />,
    );
    expect(screen.getByText("6.9s")).toBeInTheDocument();
    expect(screen.getByText("· $0.12", { exact: false })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Details for Triage" }));
    expect(screen.getByText("1,200")).toBeInTheDocument();
    expect(screen.getByText("340")).toBeInTheDocument();
    expect(screen.getByText("Sort the ticket")).toBeInTheDocument();
    // The card is a glance; the full record still opens in the side panel.
    expect(onSelectStep).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Open full details" }));
    expect(onSelectStep).toHaveBeenCalledWith(expect.objectContaining({ id: "triage" }));
    // The card gives way to the side panel it opened rather than floating over it.
    await waitFor(() => expect(screen.queryByText("Sort the ticket")).not.toBeInTheDocument());
  });

  it("reads a sub-cent cost the way the rest of the run does, and hides one that rounds to zero", () => {
    setup(
      run({
        steps: [
          step({ id: "triage", agentName: "Triage", cost: 0.0003 }),
          step({ id: "draft", agentName: "Draft", cost: 0.00001, startedAt: T0 + 1_500, completedAt: T0 + 2_000 }),
        ],
      }),
    );
    expect(screen.getByText("· $0.0003", { exact: false })).toBeInTheDocument();
    expect(screen.queryByText("$0.0000", { exact: false })).not.toBeInTheDocument();
    expect(screen.getAllByText("·", { exact: false })).toHaveLength(1);
  });

  describe("a row without a bar", () => {
    const untimed = { startedAt: null, completedAt: null };

    it("still reads each step's duration when the run's times cannot build a timeline", () => {
      setup(
        run({
          ...untimed,
          steps: [
            step({ id: "triage", agentName: "Triage", ...untimed, durationMs: 1_500 }),
            step({ id: "draft", agentName: "Draft", ...untimed, durationMs: 2_300, cost: 0.05 }),
          ],
        }),
      );
      expect(screen.getByText("1.5s")).toBeInTheDocument();
      expect(screen.getByText("2.3s")).toBeInTheDocument();
      expect(screen.getByText("· $0.0500", { exact: false })).toBeInTheDocument();
      // The column the readings sit in is named rather than left blank.
      expect(screen.getByText("Duration")).toBeInTheDocument();
    });

    it("reads the duration of a step that has no start time on a timeline that has one", () => {
      setup(
        run({
          steps: [
            step({ id: "triage", agentName: "Triage" }),
            step({ id: "draft", agentName: "Draft", ...untimed, durationMs: 4_200 }),
          ],
        }),
      );
      expect(screen.getByText("4.2s")).toBeInTheDocument();
    });

    it("prints nothing for a step that never ran, and a cost alone when that is all there is", () => {
      setup(
        run({
          steps: [
            step({ id: "triage", agentName: "Triage" }),
            step({ id: "draft", agentName: "Draft", ...untimed, durationMs: null }),
            step({ id: "send", agentName: "Send", ...untimed, durationMs: null, cost: 0.02 }),
          ],
        }),
      );
      expect(screen.queryByText("-")).not.toBeInTheDocument();
      expect(screen.getByText("$0.0200")).toBeInTheDocument();
      expect(screen.queryByText("·", { exact: false })).not.toBeInTheDocument();
    });
  });

  describe("a loop's header", () => {
    const loopRun = () =>
      run({
        steps: [
          step({
            id: "s1",
            nodeId: "loop",
            agentName: "Looper",
            loopIndex: 0,
            startedAt: T0,
            completedAt: T0 + 100,
            durationMs: 100,
            cost: 0.01,
            tokenUsage: { promptTokens: 1_000, completionTokens: 200 },
            inputData: "first iteration input",
          }),
          step({
            id: "s2",
            nodeId: "loop",
            agentName: "Looper",
            loopIndex: 1,
            startedAt: T0 + 1_200,
            completedAt: T0 + 1_500,
            durationMs: 300,
            cost: 0.02,
            tokenUsage: { promptTokens: 500, completionTokens: 100 },
          }),
        ],
        actions: [
          action({ id: "a1", nodeId: "loop", stepId: "s1" }),
          action({ id: "a2", nodeId: "loop", stepId: "s2" }),
          action({ id: "a3", nodeId: "loop", stepId: "s2" }),
        ],
      });

    it("sums every iteration on its card and cannot open one iteration's details", async () => {
      const user = userEvent.setup();
      const onSelectStep = vi.fn();
      render(<RunAuditTable run={loopRun()} selectedStepId={null} onSelectStep={onSelectStep} />);

      await user.click(screen.getByRole("button", { name: "Details for Looper" }));
      const card = await screen.findByRole("dialog");
      const cell = (label: string) => within(card).getByText(label).nextElementSibling?.textContent;
      expect(cell("Duration")).toBe("400ms");
      expect(cell("Cost")).toBe("$0.0300");
      expect(cell("Tokens in")).toBe("1,500");
      expect(cell("Tokens out")).toBe("300");
      expect(cell("Tool calls")).toBe("3");
      expect(within(card).getByText("2 iterations")).toBeInTheDocument();
      expect(within(card).queryByText("first iteration input")).not.toBeInTheDocument();
      expect(within(card).queryByRole("button", { name: "Open full details" })).not.toBeInTheDocument();
      expect(onSelectStep).not.toHaveBeenCalled();
    });

    it("keeps drawing the whole loop's span once its iterations are open", async () => {
      const user = userEvent.setup();
      setup(loopRun());
      const headerBar = () => screen.getAllByRole("button", { name: "Details for Looper" })[0];
      const collapsed = headerBar().getAttribute("style");

      await user.click(screen.getByRole("button", { name: "Expand iterations" }));
      expect(screen.getAllByRole("button", { name: "Details for Looper" })).toHaveLength(3);
      expect(headerBar().getAttribute("style")).toBe(collapsed);
    });
  });
});
