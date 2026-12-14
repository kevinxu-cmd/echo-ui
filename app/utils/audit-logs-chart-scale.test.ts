import { describe, expect, it } from "vitest";
import {
  computeLogsChartLayout,
  alignmentScoreValue,
  showXLabel,
  xLabelStep,
  type ChartScaleDims,
  type ChartScaleRound,
} from "./audit-logs-chart-scale";

const DIMS: ChartScaleDims = { left: 0, top: 0, innerWidth: 100, innerHeight: 100 };

function scored(round: number, alignmentScore: number): ChartScaleRound {
  return { round, alignmentScore };
}

function pending(round: number): ChartScaleRound {
  return { round, scoringPending: true };
}

describe("alignmentScoreValue", () => {
  it("is a number only for rounds with a numeric alignment score and no pending flag", () => {
    expect(alignmentScoreValue(scored(0, 50))).toBe(50);
    expect(alignmentScoreValue(pending(0))).toBeNull();
    expect(alignmentScoreValue({ round: 0, alignmentScore: null })).toBeNull();
    expect(alignmentScoreValue({ round: 0, alignmentScore: 50, scoringPending: true })).toBeNull();
  });
});

describe("computeLogsChartLayout", () => {
  it("returns an empty layout for zero rounds", () => {
    expect(computeLogsChartLayout([], DIMS)).toMatchObject({ bandWidth: 0, centers: [], points: [], linePaths: [] });
  });

  it("centers every round in its band, offset by the left padding, and skips points for pending rounds", () => {
    const layout = computeLogsChartLayout([scored(0, 80), pending(1), scored(2, 60), scored(3, 50)], {
      ...DIMS,
      left: 48,
    });
    expect(layout.bandWidth).toBe(25);
    expect(layout.centers).toEqual([60.5, 85.5, 110.5, 135.5]);
    expect(layout.points.map((p) => [p.index, p.x])).toEqual([
      [0, 60.5],
      [2, 110.5],
      [3, 135.5],
    ]);
  });

  it("maps the score to y with 100 at the top and clamps out-of-range scores", () => {
    const layout = computeLogsChartLayout(
      [scored(0, 100), scored(1, 0), scored(2, 75), scored(3, 140), scored(4, -20)],
      { left: 0, top: 10, innerWidth: 90, innerHeight: 200 },
    );
    expect(layout.points.map((p) => p.y)).toEqual([10, 210, 60, 10, 210]);
  });

  it("breaks the line at pending rounds and draws no path for an isolated point", () => {
    const layout = computeLogsChartLayout(
      [scored(0, 50), scored(1, 60), pending(2), scored(3, 70), scored(4, 80)],
      DIMS,
    );
    expect(layout.linePaths).toEqual(["M 10.00 50.00 L 30.00 40.00", "M 70.00 30.00 L 90.00 20.00"]);
    expect(computeLogsChartLayout([pending(0), scored(1, 50), pending(2)], DIMS).linePaths).toEqual([]);
  });
});

describe("x labels", () => {
  it.each([
    [80, 1],
    [60, 1],
    [30, 2],
    [12, 5],
    [0, 1],
    [Number.NaN, 1],
  ])("band width %d -> step %d", (width, step) => {
    expect(xLabelStep(width)).toBe(step);
  });

  it.each([
    [9, 10, 4, true],
    [0, 10, 4, true],
    [4, 10, 4, true],
    [8, 10, 4, false],
    [3, 5, 1, true],
    [0, 1, 3, true],
  ])("showXLabel(%d, %d, %d) -> %s", (index, count, step, shown) => {
    expect(showXLabel(index, count, step)).toBe(shown);
  });
});
