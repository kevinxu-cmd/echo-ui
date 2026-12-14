import { describe, expect, it } from "vitest";

import type { ToolConnectionEntry } from "~/lib/agents.server";
import type {
  RunSeries,
  RunSeriesBucket,
  RunSummary,
} from "~/lib/workflows.mappers";

import {
  activityColumns,
  automationRows,
  AUTOMATION_CAP,
  buildRunLanes,
  columnPlacement,
  consoleWindowRange,
  LANE_CAP,
  localDayStart,
  mergeLaneRuns,
  nextHomeVisit,
  parseConsoleWindow,
  todayMetrics,
  workspaceSummary,
} from "./home-console-core";
import type { HomeWorkflowCard } from "./home-core";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
// Thursday 2026-11-12 15:30 UTC.
const NOW = Date.UTC(2026, 10, 12, 15, 30);

function bucket(
  start: number,
  counts: Partial<RunSeriesBucket> = {},
): RunSeriesBucket {
  const b = {
    start,
    succeeded: 0,
    failed: 0,
    running: 0,
    waiting: 0,
    cancelled: 0,
    rejected: 0,
    pending: 0,
    ...counts,
  };
  const total =
    b.succeeded +
    b.failed +
    b.running +
    b.waiting +
    b.cancelled +
    b.rejected +
    b.pending;
  return { ...b, total: counts.total ?? total };
}

function series(items: RunSeriesBucket[]): RunSeries {
  return { bucketMs: HOUR, items };
}

function run(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    id: "r1",
    workflowId: "w1",
    workflowName: "Invoices",
    runNumber: 1,
    versionNumber: 1,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "manual",
    input: null,
    nodeCount: 3,
    succeededCount: 3,
    failedCount: 0,
    durationMs: null,
    totalTokens: null,
    totalCost: null,
    createdBy: "u1",
    createdByName: null,
    createdAt: NOW - 30 * MIN,
    startedAt: NOW - 30 * MIN,
    completedAt: NOW - 20 * MIN,
    ...overrides,
  };
}

function workflow(overrides: Partial<HomeWorkflowCard>): HomeWorkflowCard {
  return {
    id: "w",
    name: "W",
    iconName: null,
    graphShape: null,
    triggerKinds: [],
    cronExpression: null,
    cronTimezone: null,
    nodeCount: 1,
    connectorProviders: [],
    lastRunAt: null,
    updatedAt: 0,
    runCount: 0,
    description: "",
    ownedByUser: true,
    publishedByName: null,
    ...overrides,
  };
}

function connection(provider: string, connected: boolean): ToolConnectionEntry {
  return {
    provider,
    name: provider,
    connected,
    configured: connected,
    auth_mode: "oauth",
    category: "integration",
    credential_fields: [],
    scope_options: [],
    tools: [],
    auth_actions: [],
    actions: [],
  };
}

describe("parseConsoleWindow", () => {
  it("keeps a known window and falls back to 6h otherwise", () => {
    expect(parseConsoleWindow("6h")).toBe("6h");
    expect(parseConsoleWindow("7d")).toBe("7d");
    expect(parseConsoleWindow("2h")).toBe("6h");
    expect(parseConsoleWindow(null)).toBe("6h");
    expect(parseConsoleWindow(undefined)).toBe("6h");
  });

  it("defaults to since last visit when there is one, and a preset still wins", () => {
    expect(parseConsoleWindow(null, NOW - DAY)).toBe("last");
    expect(parseConsoleWindow("last", NOW - DAY)).toBe("last");
    expect(parseConsoleWindow("1h", NOW - DAY)).toBe("1h");
    expect(parseConsoleWindow("last", null)).toBe("6h");
  });
});

describe("nextHomeVisit", () => {
  const MIN = 60_000;

  it("starts with no previous visit, and again for a different user", () => {
    expect(nextHomeVisit(null, "u1", NOW)).toEqual({ userId: "u1", seen: NOW, since: null });
    expect(nextHomeVisit({ userId: "u2", seen: NOW - DAY, since: NOW - 2 * DAY }, "u1", NOW)).toEqual({
      userId: "u1",
      seen: NOW,
      since: null,
    });
  });

  it("keeps since across loads within 30 minutes, so a reload does not move it", () => {
    const visit = { userId: "u1", seen: NOW - 30 * MIN, since: NOW - DAY };
    expect(nextHomeVisit(visit, "u1", NOW)).toEqual({ userId: "u1", seen: NOW, since: NOW - DAY });
  });

  it("moves since to the last load once the gap passes 30 minutes", () => {
    const visit = { userId: "u1", seen: NOW - 31 * MIN, since: NOW - DAY };
    expect(nextHomeVisit(visit, "u1", NOW)).toEqual({ userId: "u1", seen: NOW, since: NOW - 31 * MIN });
  });
});

describe("consoleWindowRange", () => {
  it("ends at now and spans the window", () => {
    expect(consoleWindowRange("1h", NOW)).toEqual({
      fromMs: NOW - HOUR,
      toMs: NOW,
    });
    expect(consoleWindowRange("6h", NOW)).toEqual({
      fromMs: NOW - 6 * HOUR,
      toMs: NOW,
    });
    expect(consoleWindowRange("24h", NOW)).toEqual({
      fromMs: NOW - DAY,
      toMs: NOW,
    });
    expect(consoleWindowRange("7d", NOW)).toEqual({
      fromMs: NOW - 7 * DAY,
      toMs: NOW,
    });
  });

  it("starts the last-visit window at the visit, at most 7 days back", () => {
    expect(consoleWindowRange("last", NOW, NOW - 3 * HOUR)).toEqual({ fromMs: NOW - 3 * HOUR, toMs: NOW });
    expect(consoleWindowRange("last", NOW, NOW - 30 * DAY)).toEqual({ fromMs: NOW - 7 * DAY, toMs: NOW });
    expect(consoleWindowRange("last", NOW, null)).toEqual({ fromMs: NOW - 6 * HOUR, toMs: NOW });
  });
});

describe("activityColumns", () => {
  it("returns no columns for a missing series", () => {
    expect(activityColumns(null)).toEqual([]);
  });

  it("folds the seven statuses into four stacked bands", () => {
    const cols = activityColumns(
      series([
        bucket(NOW - HOUR, {
          failed: 1,
          rejected: 2,
          waiting: 3,
          running: 4,
          pending: 5,
          succeeded: 6,
          cancelled: 7,
        }),
      ]),
    );
    expect(cols).toEqual([
      {
        startMs: NOW - HOUR,
        failed: 3,
        waiting: 3,
        running: 9,
        succeeded: 13,
        total: 28,
      },
    ]);
  });
});

describe("columnPlacement", () => {
  const range = consoleWindowRange("6h", NOW);

  it("puts a bucket where its start falls on the window's scale", () => {
    expect(columnPlacement(NOW - 3 * HOUR, HOUR, range)).toEqual({
      leftPct: 50,
      widthPct: (1 / 6) * 100,
    });
  });

  it("clips a bucket that straddles the window's start", () => {
    const place = columnPlacement(NOW - 6 * HOUR - 30 * MIN, HOUR, range)!;
    expect(place.leftPct).toBe(0);
    expect(place.widthPct).toBeCloseTo((0.5 / 6) * 100);
  });

  it("drops a bucket wholly outside the window", () => {
    expect(columnPlacement(NOW - 8 * HOUR, HOUR, range)).toBeNull();
    expect(columnPlacement(NOW, HOUR, range)).toBeNull();
  });
});

describe("mergeLaneRuns", () => {
  it("adds in-flight runs the window missed, once, keeping only the lane fields", () => {
    const merged = mergeLaneRuns(
      [run({ id: "a" }), run({ id: "b", status: "running", completedAt: null })],
      [run({ id: "b", status: "running", completedAt: null }), run({ id: "c", status: "waiting", completedAt: null })],
    );
    expect(merged.map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(Object.keys(merged[0]).sort()).toEqual(
      ["completedAt", "createdAt", "id", "startedAt", "status", "workflowId", "workflowName"],
    );
  });
});

describe("buildRunLanes", () => {
  const range = consoleWindowRange("1h", NOW);

  it("clamps a still-running run that started before the window to the full width", () => {
    const { lanes } = buildRunLanes(
      [
        run({
          status: "running",
          startedAt: NOW - 2 * HOUR,
          completedAt: null,
        }),
      ],
      range,
      NOW,
    );
    expect(lanes[0].bars[0]).toMatchObject({
      tone: "running",
      leftPct: 0,
      widthPct: 100,
      labelled: false,
    });
  });

  it("falls back to createdAt when the run never started", () => {
    const { lanes } = buildRunLanes(
      [
        run({
          status: "pending",
          startedAt: null,
          createdAt: NOW - 30 * MIN,
          completedAt: null,
        }),
      ],
      range,
      NOW,
    );
    expect(lanes[0].bars[0]).toMatchObject({
      tone: "running",
      leftPct: 50,
      widthPct: 50,
    });
  });

  it("maps every status to a tone and labels only waiting and failed", () => {
    const statuses = [
      ["succeeded", "done", false],
      ["cancelled", "done", false],
      ["running", "running", false],
      ["pending", "running", false],
      ["waiting", "waiting", true],
      ["failed", "failed", true],
      ["rejected", "failed", true],
    ] as const;
    for (const [status, tone, labelled] of statuses) {
      const { lanes } = buildRunLanes([run({ status })], range, NOW);
      expect(lanes[0].bars[0]).toMatchObject({ tone, labelled });
    }
  });

  it("caps lanes at LANE_CAP, latest activity first, and counts the rest", () => {
    const runs = Array.from({ length: 10 }, (_, i) =>
      run({
        id: `r${i}`,
        workflowId: `w${i}`,
        workflowName: `Flow ${i}`,
        startedAt: NOW - 50 * MIN,
        completedAt: NOW - (40 - i) * MIN,
      }),
    );
    const { lanes, hiddenLaneCount } = buildRunLanes(runs, range, NOW);
    expect(LANE_CAP).toBe(8);
    expect(lanes).toHaveLength(8);
    expect(hiddenLaneCount).toBe(2);
    expect(lanes[0]).toMatchObject({ workflowId: "w9", name: "Flow 9" });
    expect(lanes.map((l) => l.lastActivityMs)).toEqual(
      [...lanes.map((l) => l.lastActivityMs)].sort((a, b) => b - a),
    );
  });

  it("groups by workflow, sorts bars by start, and drops runs outside the range", () => {
    const runs = [
      run({
        id: "late",
        startedAt: NOW - 10 * MIN,
        completedAt: NOW + 5 * MIN,
      }),
      run({
        id: "early",
        startedAt: NOW - 3 * HOUR,
        completedAt: NOW - 50 * MIN,
      }),
      run({
        id: "gone",
        startedAt: NOW - 3 * HOUR,
        completedAt: NOW - 2 * HOUR,
      }),
      run({ id: "future", startedAt: NOW + MIN, completedAt: null }),
      run({ id: "other", workflowId: "w2", workflowName: "Other" }),
      // A failed run that ended before the window must not open a lane of its own.
      run({
        id: "stale",
        workflowId: "w3",
        status: "failed",
        startedAt: NOW - 3 * HOUR,
        completedAt: NOW - 2 * HOUR,
      }),
    ];
    const { lanes, hiddenLaneCount } = buildRunLanes(runs, range, NOW);
    expect(lanes.map((l) => l.workflowId).sort()).toEqual(["w1", "w2"]);
    expect(hiddenLaneCount).toBe(0);
    const w1 = lanes.find((l) => l.workflowId === "w1");
    expect(w1?.bars.map((b) => b.runId)).toEqual(["early", "late"]);
    for (const bar of lanes.flatMap((l) => l.bars)) {
      expect(bar.leftPct).toBeGreaterThanOrEqual(0);
      expect(bar.widthPct).toBeGreaterThanOrEqual(0);
      expect(bar.leftPct + bar.widthPct).toBeLessThanOrEqual(100);
    }
  });
});

describe("localDayStart", () => {
  it("uses UTC midnight when the offset is unknown", () => {
    expect(localDayStart(NOW, null)).toBe(Date.UTC(2026, 10, 12));
  });

  it("follows the getTimezoneOffset sign (positive west of UTC)", () => {
    // 03:00 UTC on the 12th is 22:00 on the 11th in UTC-5.
    const ms = Date.UTC(2026, 10, 12, 3);
    expect(localDayStart(ms, 300)).toBe(Date.UTC(2026, 10, 11, 5));
    // UTC+9 (offset -540): 03:00 UTC is already noon local on the 12th.
    expect(localDayStart(ms, -540)).toBe(Date.UTC(2026, 10, 11, 15));
  });
});

describe("todayMetrics", () => {
  it("returns null for a missing series", () => {
    expect(todayMetrics(null, NOW, 0)).toBeNull();
  });

  it("returns four metrics with a seven-day spark from hourly UTC buckets", () => {
    const start = Date.UTC(2026, 10, 6);
    const items: RunSeriesBucket[] = [];
    for (let t = start; t <= NOW; t += HOUR)
      items.push(bucket(t, { succeeded: 1 }));
    const metrics = todayMetrics(series(items), NOW, null);
    expect(metrics?.map((m) => m.key)).toEqual([
      "runs",
      "succeeded",
      "failed",
      "waiting",
    ]);
    for (const m of metrics ?? []) expect(m.spark).toHaveLength(7);
    const runs = metrics?.find((m) => m.key === "runs");
    // 00:00 through 15:00 today is 16 buckets; full days before are 24.
    expect(runs?.value).toBe(16);
    expect(runs?.spark).toEqual([24, 24, 24, 24, 24, 24, 16]);
    expect(runs?.delta).toEqual({
      direction: "flat",
      tone: "neutral",
      value: 0,
      unit: "count",
    });
  });

  it("counts a 03:00 UTC bucket toward the previous local day in UTC-5", () => {
    // Local now is 10:30 on the 12th; local today began at 05:00 UTC.
    const metrics = todayMetrics(
      series([
        bucket(Date.UTC(2026, 10, 12, 3), { failed: 2 }),
        bucket(Date.UTC(2026, 10, 12, 6), { failed: 1 }),
      ]),
      NOW,
      300,
    );
    const failed = metrics?.find((m) => m.key === "failed");
    expect(failed?.value).toBe(1);
    expect(failed?.spark.slice(-2)).toEqual([2, 1]);
  });

  it("compares today with the same elapsed span yesterday", () => {
    const yesterday = NOW - DAY;
    const metrics = todayMetrics(
      series([
        bucket(Date.UTC(2026, 10, 11, 2), {
          failed: 1,
          rejected: 1,
          waiting: 1,
        }),
        // After 15:30 yesterday: outside the comparison span.
        bucket(yesterday + HOUR, { failed: 5 }),
        bucket(Date.UTC(2026, 10, 12, 2), { failed: 4, waiting: 1 }),
      ]),
      NOW,
      null,
    );
    const failed = metrics?.find((m) => m.key === "failed");
    expect(failed?.value).toBe(4);
    expect(failed?.delta).toEqual({
      direction: "up",
      tone: "bad",
      value: 2,
      unit: "count",
    });
    const runs = metrics?.find((m) => m.key === "runs");
    expect(runs?.delta).toEqual({
      direction: "up",
      tone: "good",
      value: 2,
      unit: "count",
    });
    const waiting = metrics?.find((m) => m.key === "waiting");
    expect(waiting?.delta).toEqual({
      direction: "flat",
      tone: "neutral",
      value: 0,
      unit: "count",
    });
  });

  it("leaves the current, partly elapsed hour out of the delta on both sides", () => {
    // NOW is 15:30; the 15:00 buckets today and yesterday have not completed their span.
    const metrics = todayMetrics(
      series([
        bucket(Date.UTC(2026, 10, 11, 14), { failed: 1 }),
        bucket(Date.UTC(2026, 10, 11, 15), { failed: 7 }),
        bucket(Date.UTC(2026, 10, 12, 14), { failed: 1 }),
        bucket(Date.UTC(2026, 10, 12, 15), { failed: 3 }),
      ]),
      NOW,
      null,
    );
    const failed = metrics?.find((m) => m.key === "failed");
    expect(failed?.value).toBe(4);
    expect(failed?.spark.slice(-2)).toEqual([8, 4]);
    expect(failed?.delta).toEqual({
      direction: "flat",
      tone: "neutral",
      value: 0,
      unit: "count",
    });
  });

  it("drops every delta when the buckets are coarser than an hour", () => {
    const metrics = todayMetrics(
      {
        bucketMs: DAY,
        items: [
          bucket(Date.UTC(2026, 10, 11), { succeeded: 2, failed: 1 }),
          bucket(Date.UTC(2026, 10, 12), { succeeded: 5 }),
        ],
      },
      NOW,
      null,
    );
    expect(metrics?.map((m) => m.delta)).toEqual([null, null, null, null]);
    const succeeded = metrics?.find((m) => m.key === "succeeded");
    expect(succeeded?.value).toBe(5);
    expect(succeeded?.spark.slice(-2)).toEqual([2, 5]);
  });

  it("reports the success-rate change in whole points", () => {
    const metrics = todayMetrics(
      series([
        bucket(Date.UTC(2026, 10, 11, 9), {
          succeeded: 8,
          failed: 1,
          cancelled: 1,
        }),
        bucket(Date.UTC(2026, 10, 12, 9), { succeeded: 9, rejected: 1 }),
      ]),
      NOW,
      null,
    );
    const succeeded = metrics?.find((m) => m.key === "succeeded");
    expect(succeeded?.value).toBe(9);
    expect(succeeded?.delta).toEqual({
      value: 10,
      unit: "points",
      direction: "up",
      tone: "good",
    });
  });

  it("drops the success-rate delta when either side finished nothing", () => {
    const metrics = todayMetrics(
      series([
        bucket(Date.UTC(2026, 10, 11, 9), { running: 3 }),
        bucket(Date.UTC(2026, 10, 12, 9), { succeeded: 2 }),
      ]),
      NOW,
      null,
    );
    expect(metrics?.find((m) => m.key === "succeeded")?.delta).toBeNull();
  });
});

describe("automationRows", () => {
  it("lists schedules first, then triggers by name, and skips manual-only workflows", () => {
    const { rows, total } = automationRows([
      workflow({ id: "hook", name: "A hook", triggerKinds: ["webhook"] }),
      workflow({ id: "manual", name: "Manual", triggerKinds: ["manual"] }),
      workflow({ id: "none", name: "None", triggerKinds: [] }),
      workflow({
        id: "cron",
        name: "Z cron",
        triggerKinds: ["cron"],
        cronExpression: "0 9 * * *",
      }),
    ]);
    expect(total).toBe(2);
    expect(rows).toEqual([
      {
        workflowId: "cron",
        name: "Z cron",
        iconName: null,
        kind: "schedule",
        cadence: "Daily 9:00 AM",
      },
      {
        workflowId: "hook",
        name: "A hook",
        iconName: null,
        kind: "trigger",
        cadence: "Webhook",
      },
    ]);
  });

  it("labels by the automation kind, not a leading manual entry", () => {
    const { rows } = automationRows([
      workflow({ id: "a", name: "A", triggerKinds: ["manual", "webhook"] }),
      workflow({
        id: "b",
        name: "B",
        triggerKinds: ["webhook", "cron"],
        cronExpression: "0 * * * *",
      }),
    ]);
    expect(rows.map((r) => [r.workflowId, r.kind, r.cadence])).toEqual([
      ["b", "schedule", "Hourly"],
      ["a", "trigger", "Webhook"],
    ]);
  });

  it("caps rows at AUTOMATION_CAP and reports the uncapped total", () => {
    const many = Array.from({ length: 7 }, (_, i) =>
      workflow({ id: `w${i}`, name: `W${i}`, triggerKinds: ["event"] }),
    );
    const { rows, total } = automationRows(many);
    expect(AUTOMATION_CAP).toBe(5);
    expect(rows).toHaveLength(5);
    expect(total).toBe(7);
  });
});

describe("workspaceSummary", () => {
  it("leaves the counts unknown when connections failed to load", () => {
    expect(workspaceSummary("Acme", null)).toEqual({
      orgName: "Acme",
      connected: null,
      total: null,
      providers: [],
    });
  });

  it("counts connected entries and lists their providers", () => {
    expect(
      workspaceSummary(null, [
        connection("gmail", true),
        connection("slack", false),
        connection("notion", true),
      ]),
    ).toEqual({
      orgName: null,
      connected: 2,
      total: 3,
      providers: ["gmail", "notion"],
    });
  });
});
