import { describe, expect, it } from "vitest";

import {
  workflowCompactTokenCount,
  workflowRunExecutionRows,
  workflowRunStepErrorLine,
  workflowRunStepMetaLine,
  workflowRunStepTokenTotal,
} from "./run-node-executions";
import type { RunStepDetail } from "~/lib/workflows.mappers";

function step(overrides: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "s1",
    nodeId: "n1",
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

describe("workflowCompactTokenCount", () => {

  it("compacts thousands and millions", () => {
    expect(workflowCompactTokenCount(1000)).toBe("1k");
    expect(workflowCompactTokenCount(1240)).toBe("1.2k");
    expect(workflowCompactTokenCount(12_500)).toBe("12.5k");
    expect(workflowCompactTokenCount(128_400)).toBe("128k");
    expect(workflowCompactTokenCount(3_400_000)).toBe("3.4m");
  });

  it("never prints a negative or non-finite total", () => {
    expect(workflowCompactTokenCount(-5)).toBe("0");
    expect(workflowCompactTokenCount(Number.NaN)).toBe("0");
  });
});

describe("workflowRunStepTokenTotal", () => {
  it("sums prompt and completion", () => {
    expect(workflowRunStepTokenTotal(step({ tokenUsage: { promptTokens: 900, completionTokens: 340 } }))).toBe(1240);
  });

  it("is null when the engine recorded nothing", () => {
    expect(workflowRunStepTokenTotal(step())).toBeNull();
    expect(workflowRunStepTokenTotal(step({ tokenUsage: { promptTokens: 0, completionTokens: 0 } }))).toBeNull();
  });
});

describe("workflowRunStepMetaLine", () => {

  it("reports duration, retries, tokens and cost", () => {
    const meta = workflowRunStepMetaLine(
      step({
        durationMs: 2340,
        attempt: 3,
        tokenUsage: { promptTokens: 900, completionTokens: 340 },
        cost: 0.0142,
      }),
    );
    expect(meta.facts).toEqual(["2.3s", "attempt 3", "1.2k tokens", "$0.0142"]);
  });

  it("hides the attempt counter on a first try and a zero cost", () => {
    expect(workflowRunStepMetaLine(step({ attempt: 1, cost: 0, durationMs: 450 })).facts).toEqual(["450ms"]);
  });

  it("omits an unrecorded duration rather than printing a dash", () => {
    expect(workflowRunStepMetaLine(step({ durationMs: null })).facts).toEqual([]);
    expect(workflowRunStepMetaLine(step({ durationMs: -1 })).facts).toEqual([]);
  });
});

describe("workflowRunStepErrorLine", () => {
  it("is null without an error", () => {
    expect(workflowRunStepErrorLine(null)).toBeNull();
    expect(workflowRunStepErrorLine("   ")).toBeNull();
  });

  it("keeps a short reason whole and truncates a long one", () => {
    expect(workflowRunStepErrorLine("  upstream timed out ")).toBe("upstream timed out");
    expect(workflowRunStepErrorLine("e".repeat(400))).toBe(`${"e".repeat(160)}…`);
  });
});

describe("workflowRunExecutionRows", () => {
  const loop = (loopIndex: number, overrides: Partial<RunStepDetail> = {}) =>
    step({ id: `s${loopIndex}`, loopIndex, durationMs: 1200, ...overrides });

  it("numbers iterations from one and keeps them oldest first", () => {
    const { rows, hiddenCount } = workflowRunExecutionRows([loop(0), loop(1, { status: "failed" })]);
    expect(hiddenCount).toBe(0);
    expect(rows.map((r) => r.label)).toEqual(["#1", "#2"]);
    expect(rows.map((r) => r.statusLabel)).toEqual(["Succeeded", "Failed"]);
    expect(rows[0].duration).toBe("1.2s");
  });

  it("falls back to position when the step carries no loop index", () => {
    expect(workflowRunExecutionRows([step({ id: "a" }), step({ id: "b" })]).rows.map((r) => r.label)).toEqual([
      "#1",
      "#2",
    ]);
  });

  it("omits a duration the engine has not recorded yet", () => {
    expect(workflowRunExecutionRows([step({ durationMs: null, status: "running" })]).rows[0].duration).toBeNull();
  });

  it("caps at five, keeping the newest and counting the rest", () => {
    const executions = Array.from({ length: 8 }, (_, i) => loop(i));
    const { rows, hiddenCount } = workflowRunExecutionRows(executions);
    expect(rows.map((r) => r.label)).toEqual(["#4", "#5", "#6", "#7", "#8"]);
    expect(hiddenCount).toBe(3);
  });
});
