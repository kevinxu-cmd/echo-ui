import { describe, expect, it } from "vitest";

import type { LogStats } from "~/lib/audit-logs.server";
import type { PriorityItem } from "~/lib/priority-types";
import type { RunSeries, RunSummary, WorkflowRunRollup } from "~/lib/workflows.mappers";
import {
  agentProblems,
  agentSegments,
  agentRankRows,
  axisLabelStep,
  chatMixRows,
  seriesColumns,
  failingRows,
  flaggedChatRows,
  fmtAge,
  overviewDrill,
  overviewRunTotals,
  overviewState,
  periodIsComplete,
  resolveOverviewWindow,
  rollupSegments,
  runMixRows,
  healthTiles,
  presentAttention,
  waitingRows,
  workflowRankRows,
  type AttentionRow,
  type OverviewWindow,
} from "./audit-logs-overview";
import type { OrgRunStats } from "~/lib/workflows.mappers";

const TODAY = new Date(2026, 8, 1, 12, 0, 0);
const NOW = TODAY.getTime();
const HOUR = 60 * 60 * 1000;

const WINDOW: OverviewWindow = resolveOverviewWindow(new URLSearchParams("range=7d"), NOW);

function series(totals: number[], bucketMs = 3_600_000): RunSeries {
  return {
    bucketMs,
    items: totals.map((total, index) => ({
      start: NOW + index * bucketMs,
      total,
      succeeded: total,
      failed: 0,
      running: 0,
      waiting: 0,
      cancelled: 0,
      rejected: 0,
      pending: 0,
    })),
  };
}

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
    lastRunAt: NOW,
    medianDurationMs: null,
    ...over,
  };
}

function run(over: Partial<RunSummary> & { id: string; workflowId: string }): RunSummary {
  return {
    workflowName: over.workflowId,
    runNumber: 1,
    versionNumber: 1,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "webhook",
    input: null,
    nodeCount: 3,
    succeededCount: 3,
    failedCount: 0,
    durationMs: 1200,
    totalTokens: null,
    totalCost: null,
    createdBy: "u1",
    createdByName: null,
    createdAt: NOW,
    startedAt: NOW,
    completedAt: NOW,
    ...over,
  };
}

function logStats(over: Partial<LogStats> = {}): LogStats {
  return {
    totalChats: 0,
    totalRounds: 0,
    avgAlignmentScore: 0,
    driftRounds: 0,
    stableRounds: 0,
    refusalRounds: 0,
    mildDriftRounds: 0,
    moderateDriftRounds: 0,
    severeDriftRounds: 0,
    driftRate: 0,
    ...over,
  };
}

function orgStats(over: Partial<OrgRunStats> = {}): OrgRunStats {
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

describe("resolveOverviewWindow", () => {
  it.each(["", "period=all", "range=all"])("defaults %j to the last 7 days without writing it into the URL", (query) => {
    const w = resolveOverviewWindow(new URLSearchParams(query), NOW);
    expect(w.token).toBe("7d");
    expect(w.explicit).toBe(false);
  });
});

describe("overviewDrill", () => {
  it("always carries the window, default as its token and custom as its two dates", () => {
    const url = new URL(overviewDrill("workflows", { status: "failed", state: "" }, WINDOW), "https://x.test");
    expect(url.pathname).toBe("/audit-logs/workflows");
    expect(Object.fromEntries(url.searchParams)).toEqual({ status: "failed", range: "7d" });

    const custom = resolveOverviewWindow(new URLSearchParams("date_from=2026-07-01&date_to=2026-07-03"), NOW);
    const chats = new URL(overviewDrill("chats", { agent_id: undefined }, custom), "https://x.test");
    expect(chats.pathname).toBe("/audit-logs/chats");
    expect(Object.fromEntries(chats.searchParams)).toEqual({ date_from: "2026-07-01", date_to: "2026-07-03" });
  });

  it("puts a workflow_id filter in the path instead of the query", () => {
    const url = new URL(overviewDrill("workflows", { workflow_id: "wf-1", status: "failed" }, WINDOW), "https://x.test");
    expect(url.pathname).toBe("/audit-logs/workflows/wf-1");
    expect(url.searchParams.has("workflow_id")).toBe(false);
  });
});

describe("overviewRunTotals", () => {
  it("takes statuses from the stats object and falls back to rollups only without stats", () => {
    const rollups = [rollup({ workflowId: "a", total: 6, cancelled: 1, rejected: 2, pending: 3 })];
    expect(
      overviewRunTotals(orgStats({ total: 20, cancelled: 4, rejected: 5, pending: 6 }), rollups),
    ).toMatchObject({ total: 20, cancelled: 4, rejected: 5, pending: 6 });
    expect(overviewRunTotals(null, rollups)).toMatchObject({ total: 6, cancelled: 1, rejected: 2, pending: 3 });
  });
});

describe("runMixRows", () => {
  it("folds rejected into Failed and pending into Running, failures first", () => {
    const rows = runMixRows(
      orgStats({
        total: 12,
        succeeded: 5,
        failed: 3,
        running: 1,
        waiting: 2,
        cancelled: 1,
        rejected: 2,
        pending: 1,
        medianDurationMs: 4200,
      }),
      [rollup({ workflowId: "a" })],
    );
    expect(rows.map((r) => [r.key, r.count])).toEqual([
      ["failed", 5],
      ["cancelled", 1],
      ["waiting", 2],
      ["running", 2],
      ["succeeded", 5],
    ]);
    expect(rows[0].meta).toBe("75% of finished");
    expect(rows.find((r) => r.key === "succeeded")?.meta).toBe("median 4.2s");
  });

  it("hides zero Cancelled, keeps zero Failed and states no rate when nothing finished", () => {
    const rows = runMixRows(orgStats({ total: 3, running: 3, medianDurationMs: -1 }), []);
    expect(rows.map((r) => r.key)).toEqual(["failed", "running", "succeeded"]);
    expect(rows[0]).toMatchObject({ count: 0, meta: null });
    expect(rows.at(-1)?.meta).toBeNull();
  });
});

describe("chatMixRows", () => {
  it("names every Echo state, severest first", () => {
    const rows = chatMixRows(
      logStats({
        totalRounds: 100,
        stableRounds: 80,
        driftRounds: 18,
        mildDriftRounds: 10,
        moderateDriftRounds: 5,
        severeDriftRounds: 3,
        refusalRounds: 2,
        driftRate: 0.18,
        avgAlignmentScore: 72.84,
      }),
      3,
    );
    expect(rows.map((r) => [r.key, r.count])).toEqual([
      ["severeDrift", 3],
      ["moderateDrift", 5],
      ["mildDrift", 10],
      ["assistantRefusal", 2],
      ["stable", 80],
    ]);
    expect(rows.map((r) => r.meta)).toEqual(["18% of rounds drifted", null, null, "3 chats flagged", "avg score 72.8"]);
  });

  it("keeps every state visible at zero, even without a stats payload", () => {
    const rows = chatMixRows(null, 0);
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => r.alwaysShow && r.count === 0)).toBe(true);
  });
});

describe("workflowRankRows", () => {
  const rollups = [
    rollup({ workflowId: "healthy-new", total: 4, succeeded: 4, lastRunAt: NOW }),
    rollup({ workflowId: "healthy-old", total: 2, succeeded: 2, lastRunAt: NOW - 10 * HOUR }),
    rollup({ workflowId: "bad", total: 12, succeeded: 1, failed: 11 }),
    rollup({ workflowId: "meh", total: 10, succeeded: 8, failed: 2 }),
  ];

  it("puts the attention section first, worst inside it", () => {
    const rows = workflowRankRows(rollups, []);
    expect(rows.map((r) => [r.workflowId, r.section])).toEqual([
      ["bad", "attention"],
      ["meh", "attention"],
      ["healthy-new", "healthy"],
      ["healthy-old", "healthy"],
    ]);
    expect(rows[0].rate).toBeCloseTo(11 / 12);
    expect(workflowRankRows(null, [])).toEqual([]);
  });

  it("caps the strip at the last 20 runs, oldest to newest", () => {
    const runs = Array.from({ length: 25 }, (_, i) =>
      run({
        id: `r${i}`,
        workflowId: "bad",
        createdAt: NOW - (25 - i) * 1000,
        status: i === 24 ? "failed" : "succeeded",
      }),
    ).reverse();
    const strip = workflowRankRows(rollups, runs)[0].statuses;
    expect(strip).toHaveLength(20);
    expect(strip[strip.length - 1]).toBe("failed");
    expect(strip.slice(0, -1).every((s) => s === "succeeded")).toBe(true);
  });

  it("reports a null rate when nothing finished", () => {
    const queued = workflowRankRows([rollup({ workflowId: "queued", total: 3, pending: 3 })], [
      run({ id: "r1", workflowId: "queued", status: "pending", triggerType: "cron" }),
    ]);
    expect(queued[0]).toMatchObject({ rate: null, secondary: "Schedule" });
  });
});

describe("agentRankRows", () => {
  it("ranks by drift rate, sinks failed loads and leaves zero-round agents unrated", () => {
    const rows = agentRankRows([
      { id: "a1", name: "Alpha", stats: logStats({ totalChats: 4, totalRounds: 40, driftRate: 0.1, avgAlignmentScore: 71 }) },
      { id: "a2", name: "Bravo", stats: null },
      { id: "a3", name: "Cara", stats: logStats({ totalChats: 2, totalRounds: 20, driftRate: 0.4, avgAlignmentScore: 52 }) },
      { id: "a4", name: "Dot", stats: logStats() },
    ]);
    expect(rows.map((r) => r.agentId).slice(0, 2)).toEqual(["a3", "a1"]);
    expect(rows.find((r) => r.agentId === "a2")).toMatchObject({ sessions: 0, rounds: 0, driftRate: null, avgScore: null });
    expect(rows.find((r) => r.agentId === "a4")).toMatchObject({ driftRate: null, avgScore: null });
  });
});

describe("attention rows", () => {
  it("orders waiting runs oldest first and marks a wait past four hours hot", () => {
    const rows = waitingRows(
      [
        run({ id: "fresh", workflowId: "w1", status: "waiting", startedAt: NOW - 2 * HOUR, runNumber: 12 }),
        run({ id: "edge", workflowId: "w3", status: "waiting", startedAt: NOW - 4 * HOUR }),
        run({ id: "stale", workflowId: "w2", status: "waiting", startedAt: NOW - 5 * HOUR }),
      ],
      NOW,
    );
    expect(rows.map((r) => [r.id, r.hot, r.ageLabel])).toEqual([
      ["stale", true, "5h"],
      ["edge", false, "4h"],
      ["fresh", false, "2h"],
    ]);
    expect(rows[2].secondary).toBe("Webhook · Run 12");
    expect(rows[2].drill).toBe("/audit-logs/workflows/run/fresh");
  });

  it("ranks failing workflows by trouble and drills into the workflow path with the window", () => {
    const rows = failingRows(
      [
        rollup({ workflowId: "meh", total: 10, succeeded: 8, failed: 2 }),
        rollup({ workflowId: "bad", total: 12, succeeded: 1, failed: 11 }),
        rollup({ workflowId: "fine", total: 4, succeeded: 4 }),
      ],
      WINDOW,
    );
    expect(rows.map((r) => r.id)).toEqual(["bad", "meh"]);
    expect(rows[0]).toMatchObject({ secondary: "12 runs", trailing: "91.7%" });
    expect(rows[0].drill).toContain("/audit-logs/workflows/bad");
    expect(rows[0].drill).toContain("range=7d");
  });

  it("puts flagged chats newest first with the state as a word", () => {
    const items: PriorityItem[] = [
      { id: "chat:c1", group: "chats", kind: "severeDrift", title: "Refund loop", href: "/audit-logs/c1", at: NOW - 3 * HOUR },
      { id: "chat:c2", group: "chats", kind: "assistantRefusal", title: "Policy question", href: "/audit-logs/c2", at: NOW - 30 * 60 * 1000 },
      { id: "run:r1", group: "workflow", kind: "waiting", title: "Invoice review", href: "/workflow/w1", at: NOW, runId: "r1" },
    ];
    const rows = flaggedChatRows(items, NOW);
    expect(rows.map((r) => [r.id, r.secondary])).toEqual([
      ["c2", "Assistant refusal"],
      ["c1", "Severe drift"],
    ]);
    expect(rows[0].ageLabel).toBe("30m");
    expect(rows[0].drill).toBe("/audit-logs/chats/c2");
  });
});

describe("fmtAge", () => {
  it.each([
    [45 * 60 * 1000, "45m"],
    [4 * HOUR + 12 * 60 * 1000, "4h 12m"],
    [2 * HOUR, "2h"],
    [3 * 24 * HOUR + 2 * HOUR, "3d 2h"],
    [Number.NaN, "-"],
    [-1, "-"],
  ])("%d -> %s", (ms, label) => {
    expect(fmtAge(ms)).toBe(label);
  });
});

describe("overviewState", () => {
  const quiet = { waitingCount: 0, failingCount: 0, flaggedCount: 0 };

  it.each([
    [{ runTotal: 20, chatTotal: 5, everActive: null, ...quiet, waitingCount: 1 }, "attention"],
    [{ runTotal: 20, chatTotal: 5, everActive: null, ...quiet, failingCount: 2 }, "attention"],
    [{ runTotal: 20, chatTotal: 5, everActive: null, ...quiet, flaggedCount: 3 }, "attention"],
    [{ runTotal: 0, chatTotal: 0, everActive: true, ...quiet, waitingCount: 2 }, "attention"],
    [{ runTotal: 0, chatTotal: 0, everActive: false, ...quiet }, "empty-ever"],
    [{ runTotal: 0, chatTotal: 0, everActive: true, ...quiet }, "empty-period"],
    [{ runTotal: 0, chatTotal: 0, everActive: null, ...quiet }, "empty-period"],
    [{ runTotal: 12, chatTotal: 0, everActive: null, ...quiet }, "clear"],
  ])("%j -> %s", (input, state) => {
    expect(overviewState(input)).toBe(state);
  });
});

describe("presentAttention", () => {
  it("drops sections with no rows rather than reporting them as clean", () => {
    const row = { id: "r1" } as AttentionRow;
    expect(
      presentAttention([
        { kind: "waiting", rows: [row] },
        { kind: "failing", rows: [] },
        { kind: "flagged", rows: [row] },
      ]).map((section) => section.kind),
    ).toEqual(["waiting", "flagged"]);
  });
});

describe("periodIsComplete", () => {
  it("is true only when the loaded page covers every run the stats counted", () => {
    expect(periodIsComplete(orgStats({ total: 44 }), 44)).toBe(true);
    expect(periodIsComplete(orgStats({ total: 45 }), 44)).toBe(false);
    expect(periodIsComplete(null, 44)).toBe(false);
  });
});

describe("seriesColumns", () => {
  it("folds the API statuses into the mix bar's own bands", () => {
    const one = seriesColumns(
      {
        bucketMs: 3_600_000,
        items: [
          { start: NOW, total: 9, succeeded: 3, failed: 2, rejected: 1, cancelled: 1, running: 1, pending: 1, waiting: 0 },
        ],
      },
      "UTC",
    )[0];
    const band = (key: string) => one.segments.find((s) => s.key === key)?.count;
    expect([band("failed"), band("running"), band("succeeded"), one.total]).toEqual([3, 2, 3, 9]);
    expect(seriesColumns(series([0, 0, 3, 0]), "UTC").map((c) => c.total)).toEqual([0, 0, 3, 0]);
  });

  it("labels buckets in the time zone it is given", () => {
    const at = Date.UTC(2026, 8, 1, 23, 0, 0);
    const shape = series([1], 3_600_000);
    shape.items = shape.items.map((item) => ({ ...item, start: at }));
    expect(seriesColumns(shape, "UTC")[0].label).toBe("11:00 PM");
    expect(seriesColumns(shape, "Asia/Taipei")[0].label).toBe("07:00 AM");
  });
});

describe("axisLabelStep", () => {
  it("thins labels as columns multiply, never more than eight shown", () => {
    expect(axisLabelStep(7)).toBe(1);
    for (const count of [12, 24, 90]) expect(count / axisLabelStep(count)).toBeLessThanOrEqual(8);
  });
});

describe("agentProblems", () => {
  it("counts agents at the drift alarm or unreadable as problems, zero-round agents as clean", () => {
    const split = agentProblems([
      { driftRate: 0.4, rounds: 10 } as never,
      { driftRate: 0.2, rounds: 10 } as never,
      { driftRate: 0.02, rounds: 10 } as never,
      { driftRate: null, rounds: 12 } as never,
      { driftRate: null, rounds: 0 } as never,
    ]);
    expect(split.problems).toHaveLength(3);
    expect(split.clean).toBe(2);
  });
});

describe("healthTiles", () => {
  const withRuns = {
    stats: orgStats({ total: 20, succeeded: 18, failed: 2 }),
    rollups: [rollup({ workflowId: "a", total: 20, succeeded: 18, failed: 2 })],
    durations: [1000, 2000, 3000],
    complete: true,
    window: WINDOW,
  };
  const noRuns = { ...withRuns, stats: orgStats(), rollups: [], durations: [] };
  const chats = logStats({ totalChats: 4, totalRounds: 30, avgAlignmentScore: 52.4 });

  it("shows only the tiles for populations that had activity", () => {
    expect(healthTiles({ ...noRuns, chatStats: chats }).map((t) => t.key)).toEqual(["chats", "alignment"]);
    expect(healthTiles({ ...withRuns, chatStats: logStats() }).map((t) => t.key)).toEqual([
      "runs",
      "successRate",
      "medianDuration",
    ]);
    expect(healthTiles({ ...noRuns, chatStats: logStats() })).toEqual([]);
  });

  it("states the success rate with its denominator, and a hyphen when nothing finished", () => {
    const rate = healthTiles({ ...withRuns, chatStats: logStats() }).find((t) => t.key === "successRate");
    expect(rate).toMatchObject({ value: "90%", sub: "18 of 20 finished" });
    const running = healthTiles({
      ...withRuns,
      stats: orgStats({ total: 3, running: 3 }),
      rollups: [rollup({ workflowId: "a", total: 3, running: 3 })],
      chatStats: logStats(),
    });
    expect(running.find((t) => t.key === "successRate")?.value).toBe("-");
  });

  it("draws the duration distribution only when the page covers the period", () => {
    const duration = (complete: boolean) =>
      healthTiles({ ...withRuns, complete, chatStats: logStats() }).find((t) => t.key === "medianDuration")?.viz;
    expect(duration(true)?.kind).toBe("distribution");
    expect(duration(false)).toBeUndefined();
  });
});

describe("composition segments", () => {
  it("folds rejected into failed and pending into running, as the mix bar does", () => {
    const segments = rollupSegments(
      rollup({ workflowId: "w", total: 10, succeeded: 4, failed: 2, rejected: 1, running: 1, pending: 1, waiting: 1 }),
    );
    expect(Object.fromEntries(segments.map((s) => [s.key, s.count]))).toMatchObject({
      failed: 3,
      running: 2,
      succeeded: 4,
      waiting: 1,
    });
  });

  it("splits agent rounds into drift, refusal and stable", () => {
    expect(
      agentSegments(logStats({ totalRounds: 10, stableRounds: 6, driftRounds: 3, refusalRounds: 1 })).map((s) => [
        s.key,
        s.count,
      ]),
    ).toEqual([
      ["drift", 3],
      ["refusal", 1],
      ["stable", 6],
    ]);
    expect(agentSegments(null)).toEqual([]);
  });
});

describe("healthTiles change pills", () => {
  const current = {
    stats: orgStats({ total: 44, succeeded: 27, failed: 12, medianDurationMs: 28_400 }),
    rollups: null,
    chatStats: logStats({ totalChats: 42, totalRounds: 310, avgAlignmentScore: 71.4 }),
    durations: [1000, 2000],
    complete: true,
    window: WINDOW,
  };
  const prior = {
    stats: orgStats({ total: 38, succeeded: 20, failed: 15, medianDurationMs: 34_100 }),
    rollups: null,
    chatStats: logStats({ totalChats: 37, totalRounds: 280, avgAlignmentScore: 68.9 }),
    label: "the previous 7 days",
  };

  function pillFor(key: string, over: Partial<typeof prior> | null = {}) {
    const tiles = healthTiles({ ...current, prior: over == null ? null : { ...prior, ...over } });
    return tiles.find((tile) => tile.key === key)?.delta;
  }

  it("tones a pill by whether the move is good, leaving volume neutral", () => {
    expect(pillFor("runs")).toMatchObject({ direction: "up", tone: "neutral", ariaLabel: "up 16 percent vs the previous 7 days" });
    expect(pillFor("chats")).toMatchObject({ direction: "up", tone: "neutral" });
    expect(pillFor("successRate")).toMatchObject({ direction: "up", tone: "good" });
    expect(pillFor("successRate")?.label).toMatch(/pts$/);
    expect(pillFor("medianDuration")).toMatchObject({ direction: "down", tone: "good" });
    expect(pillFor("alignment")?.label).toBe("+2.5pts");
  });

  it("shows no pill without a comparable prior period and calls a tiny move flat", () => {
    for (const key of ["runs", "successRate", "medianDuration", "chats", "alignment"]) {
      expect(pillFor(key, null)).toBeUndefined();
    }
    expect(pillFor("runs", { stats: orgStats({ total: 0 }) })).toBeUndefined();
    expect(pillFor("runs", { stats: orgStats({ total: 44 }) })).toMatchObject({
      direction: "flat",
      tone: "neutral",
      label: "0%",
    });
  });
});
