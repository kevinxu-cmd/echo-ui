import { describe, expect, it } from "vitest";

import type { RunStepDetail } from "~/lib/workflows.mappers";
import {
  buildLaneScale,
  concurrentCohorts,
  laneBar,
  laneLabelPlacement,
  laneSpanBar,
  laneRows,
  loopIterations,
  projectMs,
  axisTicks,
  axisTickStepMs,
  worstStatus,
} from "./run-lanes";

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
    startedAt: null,
    completedAt: null,
    durationMs: null,
    ...over,
  };
}

const SEQUENTIAL = [
  step({ id: "a", startedAt: T0, completedAt: T0 + 300 }),
  step({ id: "b", startedAt: T0 + 300, completedAt: T0 + 600 }),
];

const WITH_GATE = [
  step({ id: "a", startedAt: T0, completedAt: T0 + 6_600 }),
  step({ id: "gate", nodeType: "checkpoint", startedAt: T0 + 6_600, completedAt: T0 + 258_600 }),
];

describe("buildLaneScale", () => {
  it("returns null when no step started or the run has zero length", () => {
    expect(buildLaneScale([step({ id: "a" })], null, null)).toBeNull();
    expect(buildLaneScale(SEQUENTIAL, T0, T0)).toBeNull();
  });

  it("spans the run's own window, else the step extremes", () => {
    expect(buildLaneScale(SEQUENTIAL, T0 - 100, T0 + 900)).toMatchObject({
      startMs: T0 - 100,
      endMs: T0 + 900,
      totalMs: 1000,
    });
    expect(buildLaneScale(SEQUENTIAL, null, null)).toMatchObject({ startMs: T0, endMs: T0 + 600 });
  });

  it("draws a short wait to scale", () => {
    const steps = [
      step({ id: "a", startedAt: T0, completedAt: T0 + 1000 }),
      step({ id: "b", startedAt: T0 + 3000, completedAt: T0 + 4000 }),
    ];
    expect(buildLaneScale(steps, T0, T0 + 4000)!.segments.every((s) => !s.compressed)).toBe(true);
  });

  it("compresses a checkpoint that dwarfs machine time into contiguous segments ending at 100", () => {
    const scale = buildLaneScale(WITH_GATE, T0, T0 + 258_600)!;
    const compressed = scale.segments.filter((s) => s.compressed);
    expect(compressed).toHaveLength(1);
    expect(compressed[0].endPct - compressed[0].startPct).toBeCloseTo(12, 5);
    expect(scale.machineMs).toBe(6_600);
    expect(scale.waitingMs).toBe(252_000);
    scale.segments.forEach((seg, i) => {
      if (i > 0) expect(seg.startPct).toBeCloseTo(scale.segments[i - 1].endPct, 6);
    });
    expect(scale.segments.at(-1)!.endPct).toBeCloseTo(100, 6);
  });

  it("never lets breaks swallow the track when a run is all waiting", () => {
    const steps = Array.from({ length: 6 }, (_, i) =>
      step({
        id: `gate${i}`,
        nodeType: "checkpoint",
        startedAt: T0 + i * 60_000,
        completedAt: T0 + i * 60_000 + 60_000,
      }),
    );
    const { segments } = buildLaneScale(steps, T0, T0 + 360_000)!;
    const reserved = segments.filter((s) => s.compressed).reduce((n, s) => n + (s.endPct - s.startPct), 0);
    expect(reserved).toBeLessThanOrEqual(48);
  });
});

describe("projectMs", () => {
  it("clamps outside the window, is linear inside and monotonic across a break", () => {
    const scale = buildLaneScale(SEQUENTIAL, T0, T0 + 600)!;
    expect(projectMs(scale, T0 - 5_000)).toBe(0);
    expect(projectMs(scale, T0 + 300)).toBeCloseTo(50, 4);
    expect(projectMs(scale, T0 + 99_999)).toBe(100);

    const gated = buildLaneScale(WITH_GATE, T0, T0 + 258_600)!;
    const samples = [0, 3_300, 6_600, 100_000, 258_600].map((ms) => projectMs(gated, T0 + ms));
    expect([...samples].sort((x, y) => x - y)).toEqual(samples);
  });
});

describe("axis ticks", () => {
  it.each([
    [800, 200],
    [6_600, 2_000],
    [100_000, 30_000],
    [600_000, 120_000],
    [30 * 86_400_000, 6 * 86_400_000],
  ])("steps a %dms run by %dms", (total, stepMs) => {
    expect(axisTickStepMs(total, 5)).toBe(stepMs);
  });

  it("rules whole increments where the scale puts them", () => {
    const scale = buildLaneScale(SEQUENTIAL, T0, T0 + 600)!;
    const ticks = axisTicks(scale);
    expect(ticks.map((tick) => tick.ms)).toEqual([200, 400]);
    for (const tick of ticks) expect(tick.pct).toBeCloseTo(projectMs(scale, T0 + tick.ms), 4);
  });

  it("sizes the increment to the live run, not to a wait that dwarfs it", () => {
    const scale = buildLaneScale(WITH_GATE, T0, T0 + 258_600)!;
    const ticks = axisTicks(scale);
    expect(ticks.map((tick) => tick.ms)).toEqual([2_000, 4_000, 6_000]);
    const wait = scale.segments.find((seg) => seg.compressed)!;
    for (const tick of ticks) expect(tick.pct).toBeLessThanOrEqual(wait.startPct);
  });

  it("drops readings that would crowd a neighbour or the total", () => {
    const scale = buildLaneScale(SEQUENTIAL, T0, T0 + 600)!;
    let last = 0;
    for (const tick of axisTicks(scale, { minGapPct: 12 })) {
      expect(tick.pct - last).toBeGreaterThanOrEqual(12);
      expect(100 - tick.pct).toBeGreaterThanOrEqual(12);
      last = tick.pct;
    }
    expect(axisTicks(scale, { maxTicks: 5, minGapPct: 60 })).toEqual([]);
  });
});

describe("laneBar", () => {
  it("aligns branches that started together and gives an instant step a hairline", () => {
    const branches = [
      step({ id: "x", startedAt: T0 + 100, completedAt: T0 + 300 }),
      step({ id: "y", startedAt: T0 + 100, completedAt: T0 + 500 }),
    ];
    const scale = buildLaneScale(branches, T0, T0 + 500)!;
    const [a, b] = branches.map((s) => laneBar(scale, s)!);
    expect(a.leftPct).toBeCloseTo(b.leftPct, 6);
    expect(b.widthPct).toBeGreaterThan(a.widthPct);
    expect(laneBar(scale, step({ id: "i", startedAt: T0 + 300, completedAt: T0 + 300 }))!.widthPct).toBeGreaterThan(0);
    expect(laneBar(scale, step({ id: "z" }))).toBeNull();
  });

  it("draws a live run's open step out to now as uncompressed machine time", () => {
    const running = [
      step({ id: "a", startedAt: T0, completedAt: T0 + 2_000 }),
      step({ id: "b", status: "running", startedAt: T0 + 2_000 }),
    ];
    const now = T0 + 42_000;
    const scale = buildLaneScale(running, T0, null, now)!;
    expect(scale.endMs).toBe(now);
    expect(scale.machineMs).toBe(42_000);
    expect(scale.segments.some((s) => s.compressed)).toBe(false);
    const bar = laneBar(scale, running[1], now)!;
    expect(bar.leftPct + bar.widthPct).toBeCloseTo(100, 6);
  });

  it("leaves a finished run's unterminated step alone", () => {
    const stuck = [step({ id: "a", status: "failed", startedAt: T0 + 100 })];
    const scale = buildLaneScale(stuck, T0, T0 + 600, T0 + 9_000)!;
    expect(scale.endMs).toBe(T0 + 600);
    expect(laneBar(scale, stuck[0], T0 + 9_000)!.widthPct).toBeCloseTo(0.4, 6);
  });
});

describe("laneSpanBar", () => {
  it("spans a loop from the first start to the last finish", () => {
    const iterations = [
      step({ id: "l0", nodeId: "retry", loopIndex: 0, startedAt: T0 + 100, completedAt: T0 + 200 }),
      step({ id: "l1", nodeId: "retry", loopIndex: 1, startedAt: T0 + 200, completedAt: T0 + 500 }),
    ];
    const scale = buildLaneScale(iterations, T0, T0 + 1_000)!;
    const bar = laneSpanBar(scale, iterations)!;
    expect(bar.leftPct).toBeCloseTo(10, 6);
    expect(bar.widthPct).toBeCloseTo(40, 6);
    expect(laneSpanBar(scale, [step({ id: "z" })])).toBeNull();
  });
});

describe("laneLabelPlacement", () => {
  it.each([
    [10, 14, 120, { side: "inside", maxWidthPx: null }],
    [10, 13.9, 120, { side: "after", maxWidthPx: null }],
    [95, 2, 120, { side: "before", maxWidthPx: null }],
    [86, 0.4, 124, { side: "after", maxWidthPx: null }],
    [86, 0.4, 125, { side: "before", maxWidthPx: null }],
    [30, 40, 500, { side: "inside", maxWidthPx: 380 }],
    [2, 3, 990, { side: "after", maxWidthPx: 942 }],
  ])("bar at %d%% width %d%% label %dpx", (leftPct, widthPct, labelPx, expected) => {
    expect(laneLabelPlacement({ bar: { leftPct, widthPct }, trackPx: 1000, labelPx, minBarPx: 8 })).toEqual(expected);
  });

  it("guesses from the bar's share of the track until something is measured", () => {
    const guess = (leftPct: number, widthPct: number) =>
      laneLabelPlacement({ bar: { leftPct, widthPct }, trackPx: 0, labelPx: 0 }).side;
    expect([guess(0, 60), guess(10, 5), guess(90, 5)]).toEqual(["inside", "after", "before"]);
  });
});

describe("concurrentCohorts", () => {
  it("finds nothing in a sequential run with touching boundaries or untimed steps", () => {
    expect(concurrentCohorts(SEQUENTIAL)).toEqual([]);
    expect(concurrentCohorts([step({ id: "a" }), step({ id: "b" })])).toEqual([]);
  });

  it("groups each fan-out separately", () => {
    const steps = [
      step({ id: "before", startedAt: T0 - 100, completedAt: T0 }),
      step({ id: "x", startedAt: T0, completedAt: T0 + 200 }),
      step({ id: "y", startedAt: T0 + 50, completedAt: T0 + 200 }),
      step({ id: "z", startedAt: T0, completedAt: T0 + 140 }),
      step({ id: "p", startedAt: T0 + 500, completedAt: T0 + 700 }),
      step({ id: "q", startedAt: T0 + 550, completedAt: T0 + 700 }),
    ];
    expect(concurrentCohorts(steps)).toEqual([
      ["x", "z", "y"],
      ["p", "q"],
    ]);
  });
});

describe("laneRows", () => {
  const loopSteps = [
    step({ id: "lead", startedAt: T0, completedAt: T0 + 100 }),
    step({ id: "i0", nodeId: "draft", loopIndex: 0, startedAt: T0 + 100, completedAt: T0 + 200 }),
    step({ id: "i1", nodeId: "draft", loopIndex: 1, startedAt: T0 + 200, completedAt: T0 + 300 }),
    step({ id: "i2", nodeId: "draft", loopIndex: 2, startedAt: T0 + 300, completedAt: T0 + 400 }),
  ];

  it("collapses a loop to one header row and unrolls it when expanded", () => {
    const collapsed = laneRows(loopSteps, new Set());
    expect(collapsed).toHaveLength(2);
    expect(collapsed[1]).toMatchObject({ loopNodeId: "draft", depth: 0 });
    const expanded = laneRows(loopSteps, new Set(["draft"]));
    expect(expanded).toHaveLength(5);
    expect(expanded.slice(2).every((r) => r.depth === 1 && r.rail === "iteration")).toBe(true);
  });

  it("indents concurrent branches and rails them as concurrent", () => {
    const steps = [
      step({ id: "before", startedAt: T0, completedAt: T0 + 100 }),
      step({ id: "x", startedAt: T0 + 100, completedAt: T0 + 300 }),
      step({ id: "y", startedAt: T0 + 100, completedAt: T0 + 900 }),
    ];
    const rows = laneRows(steps, new Set());
    expect(rows.map((r) => [r.rail, r.depth])).toEqual([
      ["none", 0],
      ["concurrent", 1],
      ["concurrent", 1],
    ]);
  });
});

describe("loopIterations", () => {
  it("orders iterations by loop index, not row order", () => {
    const steps = [
      step({ id: "i2", nodeId: "draft", loopIndex: 2 }),
      step({ id: "i0", nodeId: "draft", loopIndex: 0 }),
      step({ id: "i1", nodeId: "draft", loopIndex: 1 }),
      step({ id: "other", nodeId: "elsewhere", loopIndex: 0 }),
    ];
    expect(loopIterations(steps, "draft").map((s) => s.id)).toEqual(["i0", "i1", "i2"]);
  });
});

describe("worstStatus", () => {
  it.each([
    [["succeeded", "failed", "succeeded"], "failed"],
    [["succeeded", "running"], "running"],
    [["succeeded", "succeeded"], "succeeded"],
    [[], "succeeded"],
  ] as [string[], string][])("%j -> %s", (statuses, worst) => {
    expect(worstStatus(statuses as never)).toBe(worst);
  });
});
