import { describe, expect, it } from "vitest";

import type { WorkflowRunRollup } from "~/lib/workflows.mappers";
import { tableCsv } from "~/utils/csv";
import {
  failureRate,
  needsAttention,
  rollupCounts,
  rollupSections,
  rollupsExportTable,
  rollupTotals,
  troubledCount,
} from "./workflow-rollups";

const T0 = 1_756_304_282_000;

function rollup(over: Partial<WorkflowRunRollup> & { workflowId: string }): WorkflowRunRollup {
  return {
    workflowName: over.workflowId,
    workflowOpenable: true,
    total: 0,
    succeeded: 0,
    failed: 0,
    running: 0,
    waiting: 0,
    cancelled: 0,
    rejected: 0,
    pending: 0,
    lastRunAt: T0,
    medianDurationMs: null,
    ...over,
  };
}

describe("failureRate", () => {
  it.each([
    [{ total: 12, failed: 11, cancelled: 1 }, 1],
    [{ total: 18, succeeded: 15, running: 3 }, 0],
    [{ total: 8, succeeded: 3, failed: 1, running: 4 }, 0.25],
    [{ total: 3, running: 3 }, null],
    [{}, null],
  ] as [Partial<WorkflowRunRollup>, number | null][])("%j -> %s", (over, rate) => {
    expect(failureRate(rollup({ workflowId: "a", ...over }))).toBe(rate);
  });

  it("counts failures, cancels and rejections as trouble", () => {
    expect(troubledCount(rollup({ workflowId: "a", failed: 11, cancelled: 1, rejected: 2 }))).toBe(14);
  });
});

describe("needsAttention", () => {
  it.each([
    [{ total: 100, succeeded: 99, failed: 1 }, true],
    [{ total: 2, succeeded: 1, cancelled: 1 }, true],
    [{ total: 18, succeeded: 18 }, false],
    [{ total: 3, running: 3 }, false],
  ] as [Partial<WorkflowRunRollup>, boolean][])("%j -> %s", (over, flagged) => {
    expect(needsAttention(rollup({ workflowId: "a", ...over }))).toBe(flagged);
  });
});

describe("rollupSections", () => {
  it("puts troubled workflows first by rate then broken count, healthy ones by recency", () => {
    const input = [
      rollup({ workflowId: "older", total: 1, succeeded: 1, lastRunAt: T0 }),
      rollup({ workflowId: "flaky", total: 100, succeeded: 95, failed: 5 }),
      rollup({ workflowId: "few", total: 3, failed: 3 }),
      rollup({ workflowId: "newer", total: 1, succeeded: 1, lastRunAt: T0 + 5_000 }),
      rollup({ workflowId: "many", total: 11, failed: 11 }),
    ];
    const sections = rollupSections(input);
    expect(sections.map((s) => [s.key, s.rollups.map((r) => r.workflowId)])).toEqual([
      ["attention", ["many", "few", "flaky"]],
      ["healthy", ["newer", "older"]],
    ]);
    expect(input[0].workflowId).toBe("older");
  });

  it("drops an empty section", () => {
    expect(rollupSections([rollup({ workflowId: "a", total: 2, succeeded: 2 })]).map((s) => s.key)).toEqual(["healthy"]);
    expect(rollupSections([])).toEqual([]);
  });
});

describe("rollupCounts", () => {
  it("prints only non-zero counts, most severe first", () => {
    const counts = rollupCounts(rollup({ workflowId: "a", succeeded: 5, failed: 1, running: 2, cancelled: 1 }));
    expect(counts.map((c) => c.key)).toEqual(["failed", "cancelled", "running", "succeeded"]);
    expect(rollupCounts(rollup({ workflowId: "a" }))).toEqual([]);
  });
});

describe("rollupTotals", () => {
  it("totals the index for the KPI row", () => {
    const totals = rollupTotals([
      rollup({ workflowId: "a", total: 18, succeeded: 18 }),
      rollup({ workflowId: "b", total: 12, failed: 11, cancelled: 1 }),
      rollup({ workflowId: "c", total: 3, failed: 3 }),
    ]);
    expect(totals).toEqual({ workflows: 3, runs: 33, troubled: 15, attention: 2 });
    expect(rollupTotals([])).toEqual({ workflows: 0, runs: 0, troubled: 0, attention: 0 });
  });
});

const EN = { t: (_key: string, fallback: string) => fallback, timeZone: "UTC" };

function buildRollupsCsv(rollups: WorkflowRunRollup[]): string {
  return tableCsv(rollupsExportTable(rollups, EN));
}

describe("rollupsExportTable", () => {
  it("carries the counts and timings the index shows, and nothing a run held", () => {
    const csv = buildRollupsCsv([
      rollup({
        workflowId: "wf-1",
        workflowName: "Store Knowledge Sync",
        total: 12,
        failed: 11,
        cancelled: 1,
        medianDurationMs: 28_400,
      }),
    ]);
    const [header, row] = csv.split("\n");

    expect(header).toBe(
      "Workflow,Workflow ID,Runs,Succeeded,Failed,Rejected,Cancelled,Running,Waiting,Pending,Median duration (ms),Last run",
    );
    expect(row).toBe(
      `Store Knowledge Sync,wf-1,12,0,11,0,1,0,0,0,28400,${new Date(T0).toISOString().slice(0, 16).replace("T", " ")}`,
    );
  });

  it("quotes a name holding a comma, so the columns cannot shift", () => {
    const csv = buildRollupsCsv([rollup({ workflowId: "wf-1", workflowName: 'Sync, "daily"' })]);
    expect(csv.split("\n")[1]).toContain('"Sync, ""daily"""');
  });

  it.each([
    ["\tTab", "'\tTab,"],
    ['=HYPERLINK("x")', '"\'=HYPERLINK(""x"")",'],
  ])("neutralises a name a spreadsheet would run as a formula: %j", (name, expected) => {
    const csv = buildRollupsCsv([rollup({ workflowId: "wf-1", workflowName: name })]);
    expect(csv.split("\n")[1].startsWith(expected)).toBe(true);
  });

  it("leaves a never-run workflow's median and last run empty rather than zero", () => {
    const csv = buildRollupsCsv([
      rollup({ workflowId: "wf-1", workflowName: "Fresh", lastRunAt: null }),
    ]);
    expect(csv.split("\n")[1]).toBe("Fresh,wf-1,0,0,0,0,0,0,0,0,,");
  });
});
