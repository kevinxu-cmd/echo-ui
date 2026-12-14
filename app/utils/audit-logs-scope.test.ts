import { describe, expect, it } from "vitest";

import type { OrgRunStats, WorkflowRunRollup } from "~/lib/workflows.mappers";
import {
  applyRollupScope,
  chatScopeChips,
  parseRollupScope,
  rollupScopeChips,
  runScopeChips,
} from "./audit-logs-scope";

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

function stats(over: Partial<OrgRunStats> = {}): OrgRunStats {
  return {
    total: 0,
    succeeded: 0,
    failed: 0,
    running: 0,
    waiting: 0,
    cancelled: 0,
    rejected: 0,
    pending: 0,
    medianDurationMs: null,
    ...over,
  };
}

const MIXED = [
  rollup({ workflowId: "broken", total: 10, failed: 10 }),
  rollup({ workflowId: "fine", total: 4, succeeded: 4, lastRunAt: T0 - 1000 }),
  rollup({ workflowId: "also-fine", total: 2, succeeded: 2 }),
];

describe("parseRollupScope", () => {
  it.each([
    ["scope=attention", "attention"],
    ["scope=healthy", "healthy"],
    ["", null],
    ["scope=nonsense", null],
  ])("%s -> %s", (query, scope) => {
    expect(parseRollupScope(new URLSearchParams(query))).toBe(scope);
  });
});

describe("rollupScopeChips", () => {
  it("offers All / Needs attention / Healthy only when the index has both kinds", () => {
    expect(rollupScopeChips(MIXED).map((chip) => chip.value)).toEqual(["", "attention", "healthy"]);
    expect(rollupScopeChips([MIXED[1], MIXED[2]])).toEqual([]);
    expect(rollupScopeChips([MIXED[0]])).toEqual([]);
    expect(rollupScopeChips([])).toEqual([]);
  });
});

describe("applyRollupScope", () => {
  it.each([
    ["attention", ["broken"]],
    ["healthy", ["also-fine", "fine"]],
    [null, ["broken", "also-fine", "fine"]],
  ] as const)("%s", (scope, ids) => {
    expect(applyRollupScope(MIXED, scope).map((r) => r.workflowId)).toEqual(ids);
  });

  it("returns nothing for a scope with no members rather than falling back to all", () => {
    expect(applyRollupScope([MIXED[1], MIXED[2]], "attention")).toEqual([]);
  });
});

describe("runScopeChips", () => {
  it("offers All plus the attention statuses that occurred, and nothing when none did", () => {
    expect(runScopeChips(stats({ total: 47, succeeded: 42, failed: 3, waiting: 2 }), "").map((c) => c.value)).toEqual([
      "",
      "failed",
      "waiting",
    ]);
    expect(runScopeChips(stats({ total: 40, succeeded: 40 }), "")).toEqual([]);
  });

  it("keeps the unscoped chips while a scope is active and names an uncovered pick", () => {
    const unscoped = { total: 47, failed: 3, waiting: 2 };
    expect(runScopeChips(stats({ total: 3, failed: 3 }), "failed", unscoped).map((c) => c.value)).toEqual([
      "",
      "failed",
      "waiting",
    ]);
    const chips = runScopeChips(stats({ total: 2, running: 2 }), "cancelled", unscoped);
    expect(chips.map((chip) => chip.value)).toEqual(["", "failed", "waiting", "cancelled"]);
    expect(chips.at(-1)?.label).toBe("Cancelled");
  });
});

describe("chatScopeChips", () => {
  it("offers All, severe drift and refusal, plus an uncovered pick", () => {
    expect(chatScopeChips("").map((c) => c.value)).toEqual(["", "severeDrift", "assistantRefusal"]);
    expect(chatScopeChips("mildDrift").map((c) => c.value)).toEqual(["", "severeDrift", "assistantRefusal", "mildDrift"]);
  });
});
