import { describe, expect, it } from "vitest";

import type { RunDetail, RunStepDetail } from "~/lib/workflows.mappers";
import {
  buildComparePerNode,
  buildCompareSummary,
  costDelta,
  type CompareRunInput,
} from "./run-compare-logic";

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

function detail(overrides: Partial<RunDetail> = {}): RunDetail {
  return {
    id: "r1",
    workflowId: "w1",
    runNumber: 1,
    workflowName: "Brief",
    versionId: "v-4",
    versionNumber: 1,
    sourceDraftId: "d1",
    sourceDraftVersionId: "dv-4",
    status: "succeeded",
    triggerType: "api",
    input: null,
    output: null,
    error: null,
    runError: null,
    durationMs: 60_000,
    totalTokens: 31_400,
    totalCost: 0.28,
    createdBy: "u1",
    createdByName: null,
    createdAt: 0,
    startedAt: 0,
    completedAt: 60_000,
    steps: [],
    events: [],
    actions: [],
    ...overrides,
  };
}

function input(overrides: Partial<CompareRunInput> = {}): CompareRunInput {
  return {
    runId: "run-aaaa1111",
    detail: detail(),
    steps: [],
    status: "succeeded",
    runError: null,
    ...overrides,
  };
}

describe("costDelta", () => {
  it("reports the rounded percent change against the baseline", () => {
    expect(costDelta(0.2, 0.25)).toEqual({ label: "+25%", direction: "up" });
    expect(costDelta(0.2, 0.1)).toEqual({ label: "-50%", direction: "down" });
  });

  it("returns null for missing, zero, or negligible deltas", () => {
    expect(costDelta(null, 0.2)).toBeNull();
    expect(costDelta(0.2, null)).toBeNull();
    expect(costDelta(0, 0.2)).toBeNull();
    expect(costDelta(0.2, 0.2004)).toBeNull();
  });
});

describe("buildCompareSummary", () => {
  it("tints verdict on divergence and cost when a delta exists", () => {
    const a = input({ runId: "run-aaaa1111", status: "succeeded" });
    const b = input({
      runId: "run-bbbb2222",
      status: "waiting",
      detail: detail({ id: "r2", runNumber: 7, totalCost: 0.56 }),
    });
    const rows = buildCompareSummary(a, b);
    const byKey = Object.fromEntries(rows.map((row) => [row.key, row]));

    expect(byKey.verdict.a.value).toBe("Clean");
    expect(byKey.verdict.b.value).toBe("Blocked");
    expect(byKey.verdict.diff).toBe(true);
    expect(byKey.version).toBeUndefined();
    expect(byKey.cost.diff).toBe(true);
    expect(byKey.cost.b.delta).toEqual({ label: "+100%", direction: "up" });
    // Always-different rows never tint; the model row waits on backend ask 6.
    expect(byKey["machine-time"].diff).toBe(false);
    expect(byKey.tokens.diff).toBe(false);
    expect(byKey.model.a.value).toBe("n/a");
  });

  it("shows a dash and no tint for a run the host has no label for", () => {
    const a = input({ runId: "run-aaaa1111" });
    const b = input({ runId: "run-bbbb2222", detail: detail({ id: "r2", runNumber: 7 }) });
    const byKey = Object.fromEntries(
      buildCompareSummary(a, b, { "run-aaaa1111": "v8" }).map((row) => [row.key, row]),
    );
    expect(byKey.version.a.value).toBe("v8");
    expect(byKey.version.b.value).toBe("-");
    expect(byKey.version.b.muted).toBe("Run 7");
    expect(byKey.version.diff).toBe(false);
  });

  it("keeps identical runs tint-free", () => {
    const rows = buildCompareSummary(input(), input({ runId: "run-cccc3333" }));
    expect(rows.every((row) => !row.diff)).toBe(true);
  });

  it.each([
    ["v8", false],
    ["v7", true],
  ])("tints the version row only when the host labels differ (b=%s)", (labelB, diff) => {
    const a = input({ runId: "run-aaaa1111", detail: detail({ id: "r1", versionNumber: 9 }) });
    const b = input({ runId: "run-bbbb2222", detail: detail({ id: "r2", versionNumber: 10 }) });
    const labels = { "run-aaaa1111": "v8", "run-bbbb2222": labelB };
    const byKey = Object.fromEntries(
      buildCompareSummary(a, b, labels).map((row) => [row.key, row]),
    );
    expect(byKey.version.b.value).toBe(labelB);
    expect(byKey.version.diff).toBe(diff);
  });
});

describe("buildComparePerNode", () => {
  it("aligns nodes across both runs, aggregates loops, and tints status divergence", () => {
    const a = input({
      steps: [
        step({ id: "a1", nodeId: "seed", agentName: "Seed", durationMs: 1_000, cost: 0.01 }),
        step({ id: "a2", nodeId: "loop", loopIndex: 0, durationMs: 2_000 }),
        step({ id: "a3", nodeId: "loop", loopIndex: 1, durationMs: 3_000 }),
      ],
    });
    const b = input({
      runId: "run-bbbb2222",
      steps: [
        step({ id: "b1", nodeId: "seed", status: "failed", durationMs: 500 }),
        step({ id: "b2", nodeId: "extra", agentName: "Extra" }),
      ],
    });
    const rows = buildComparePerNode(a, b);
    expect(rows.map((row) => row.key)).toEqual(["node:seed", "node:loop", "node:extra"]);

    const seed = rows[0];
    expect(seed.label).toBe("Seed");
    expect(seed.a.value).toBe("1.0s");
    expect(seed.a.muted).toBe("$0.0100");
    expect(seed.a.status).toBeNull();
    expect(seed.b.status).toBe("failed");
    expect(seed.diff).toBe(true);

    const loop = rows[1];
    expect(loop.a.iterations).toBe(2);
    expect(loop.a.value).toBe("5.0s");
    expect(loop.b.value).toBe("not run");
    expect(loop.diff).toBe(true);

    expect(rows[2].label).toBe("Extra");
  });

  it("prefers host labels over agent names", () => {
    const rows = buildComparePerNode(
      input({ steps: [step({ nodeId: "seed", agentName: "Seed" })] }),
      input({ runId: "r2" }),
      { seed: "Research request" },
    );
    expect(rows[0].label).toBe("Research request");
  });
});
