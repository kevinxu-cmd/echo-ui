// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { RunDetail, RunStepDetail } from "~/lib/workflows.mappers";
import { RunSummary, summarizeRun } from "./run-summary";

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
    durationMs: 21_000,
    totalTokens: null,
    totalCost: null,
    createdBy: "user-1",
    createdByName: "Dana W.",
    createdAt: T0,
    startedAt: T0,
    completedAt: T0 + 21_000,
    steps: [
      step({ id: "plan", agentName: "Plan", durationMs: 3_000, tokenUsage: { promptTokens: 4_100, completionTokens: 960 } }),
      step({ id: "approve", nodeType: "checkpoint", durationMs: 9_000 }),
      step({
        id: "write",
        agentName: "Write",
        durationMs: 8_500,
        tokenUsage: { promptTokens: 38_400, completionTokens: 1_300 },
        cost: 0.03,
      }),
    ],
    events: [],
    actions: [],
    ...over,
  };
}

describe("summarizeRun", () => {
  it("totals the steps' tokens and names the slowest and the heaviest step", () => {
    const figures = summarizeRun(run());
    expect(figures.durationMs).toBe(21_000);
    expect(figures.stepCount).toBe(3);
    expect(figures.tokens).toEqual({ total: 44_760, split: { in: 42_500, out: 2_260 } });
    expect(figures.cost).toBeCloseTo(0.03);
    expect(figures.heaviest).toEqual({ name: "Write", tokens: 39_700 });
  });

  it("never calls a person's approval the slowest step", () => {
    expect(summarizeRun(run()).slowest).toEqual({ name: "Write", durationMs: 8_500 });
  });

  it("prefers the run's own totals, and claims no in/out split the steps did not report", () => {
    const figures = summarizeRun(run({ totalTokens: 500, totalCost: 0.5, steps: [step({ id: "plan" })] }));
    expect(figures.tokens).toEqual({ total: 500, split: null });
    expect(figures.cost).toBe(0.5);
    expect(figures.heaviest).toBeNull();
  });

  it("reports nothing it does not know", () => {
    const figures = summarizeRun(run({ durationMs: null, steps: [step({ id: "plan", durationMs: null })] }));
    expect(figures).toMatchObject({ durationMs: null, tokens: null, cost: null, slowest: null, heaviest: null });
  });

  it("uses the workflow's node names", () => {
    const names = new Map([["write", "Write the report"]]);
    expect(summarizeRun(run(), names).slowest?.name).toBe("Write the report");
  });
});

describe("RunSummary", () => {
  const figure = (label: string) => screen.getByText(label).parentElement!;

  it("heads the run with its trigger, start and status, then its totals", () => {
    render(<RunSummary run={run({ status: "failed" })} />);
    expect(screen.getByRole("heading", { name: "Run timeline" })).toBeInTheDocument();
    expect(screen.getByText(/^webhook · started /)).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();

    expect(within(figure("Time taken")).getByText("21.0s")).toBeInTheDocument();
    expect(within(figure("Time taken")).getByText("3 steps")).toBeInTheDocument();
    expect(within(figure("Total tokens")).getByText("45k")).toBeInTheDocument();
    expect(within(figure("Total tokens")).getByText("43k in · 2.3k out · $0.0300")).toBeInTheDocument();
    expect(within(figure("Slowest step")).getByText("Write")).toBeInTheDocument();
    expect(within(figure("Slowest step")).getByText("8.5s")).toBeInTheDocument();
    expect(within(figure("Most tokens")).getByText("40k")).toBeInTheDocument();
  });

  it("shows a dash, not a zero, for what the run did not report", () => {
    render(<RunSummary run={run({ steps: [step({ id: "plan", durationMs: null })] })} />);
    expect(within(figure("Total tokens")).getByText("-")).toBeInTheDocument();
    expect(within(figure("Slowest step")).getByText("-")).toBeInTheDocument();
    expect(within(figure("Most tokens")).getByText("-")).toBeInTheDocument();
  });
});
