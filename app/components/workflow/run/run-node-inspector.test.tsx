// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { RunStepAction, RunStepDetail } from "~/lib/workflows.mappers";
import { RunNodeInspector } from "./run-node-inspector";

function step(overrides: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "step-1",
    nodeId: "agent_1",
    nodeType: "agent",
    agentId: null,
    agentName: "Summarizer",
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
    durationMs: 450,
    ...overrides,
  };
}

function action(overrides: Partial<RunStepAction> = {}): RunStepAction {
  return {
    id: "act-1",
    stepId: "step-1",
    nodeId: "agent_1",
    sequence: 0,
    toolName: "send_email",
    callId: null,
    status: "succeeded",
    arguments: '{"to":"ada@example.com"}',
    output: "queued",
    error: null,
    argumentsTruncated: false,
    outputTruncated: false,
    createdAt: 1,
    ...overrides,
  };
}

function renderInspector(props: Partial<React.ComponentProps<typeof RunNodeInspector>> = {}) {
  return render(
    <RunNodeInspector
      runId="run-1"
      nodeId="agent_1"
      nodeLabel="Agent_1"
      nodeType="agent"
      agentName="Summarizer"
      executions={[step()]}
      {...props}
    />,
  );
}

describe("RunNodeInspector tool calls", () => {

  it("attaches each call to its own execution", () => {
    renderInspector({
      executions: [
        step({ id: "step-1", loopIndex: 0 }),
        step({ id: "step-2", loopIndex: 1 }),
      ],
      actions: [
        action({ id: "act-1", stepId: "step-1", toolName: "first_tool" }),
        action({ id: "act-2", stepId: "step-2", toolName: "second_tool" }),
      ],
    });
    // Only the latest execution is expanded by default, so only its calls show.
    expect(screen.queryByText("first_tool")).toBeNull();
    expect(screen.getByText("second_tool")).toBeInTheDocument();
  });

  it("ignores actions belonging to another node", () => {
    renderInspector({ actions: [action({ nodeId: "agent_2", toolName: "other_tool" })] });
    expect(screen.queryByText("other_tool")).toBeNull();
    expect(screen.queryByText(/tool call/)).toBeNull();
  });

  it("keeps discarded-execution actions even when the node never executed", () => {
    renderInspector({
      executions: [],
      actions: [action({ stepId: null, toolName: "send_email" })],
    });
    expect(screen.getByText("From a discarded execution")).toBeInTheDocument();
    expect(screen.getByText("send_email")).toBeInTheDocument();
  });

  it("keeps names and outcomes but withholds payloads when the viewer may not see them", () => {
    renderInspector({
      showPayloads: false,
      actions: [action(), action({ id: "act-2", stepId: null, toolName: "web_search" })],
    });
    expect(screen.getByText("send_email")).toBeInTheDocument();
    expect(screen.getByText("web_search")).toBeInTheDocument();
    expect(screen.queryByText('{"to":"ada@example.com"}')).toBeNull();
    expect(
      screen.getAllByText("Tool arguments and output are hidden on this run.").length,
    ).toBeGreaterThan(0);
  });
});
