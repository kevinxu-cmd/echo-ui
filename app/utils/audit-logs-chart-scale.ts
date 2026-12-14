
export type ChartScaleRound = {
  round: number;
  alignmentScore?: number | null;
  scoringPending?: boolean;
};

export type ChartScaleDims = {
  left: number;
  top: number;
  innerWidth: number;
  innerHeight: number;
};

type ChartPoint = {
  index: number;
  x: number;
  y: number;
};

type ChartSeries = {
  points: ChartPoint[];
  linePaths: string[];
};

type LogsChartLayout = ChartSeries & {
  bandWidth: number;
  centers: number[];
};

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function scoreToY(score: number, dims: ChartScaleDims): number {
  return dims.top + (1 - clampScore(score) / 100) * dims.innerHeight;
}

export function alignmentScoreValue(round: ChartScaleRound): number | null {
  return !round.scoringPending && typeof round.alignmentScore === "number"
    ? round.alignmentScore
    : null;
}

function bandCenters(n: number, dims: ChartScaleDims): { bandWidth: number; centers: number[] } {
  const rawBandWidth = n > 0 ? dims.innerWidth / n : 0;
  const bandWidth = Number.isFinite(rawBandWidth) ? rawBandWidth : 0;
  const centers = Array.from({ length: n }, (_, i) => dims.left + (i + 0.5) * bandWidth);
  return { bandWidth, centers };
}

function buildSeries(
  rounds: ChartScaleRound[],
  centers: number[],
  dims: ChartScaleDims,
  selectValue: (round: ChartScaleRound) => number | null,
): ChartSeries {
  const points: ChartPoint[] = [];
  for (let i = 0; i < rounds.length; i++) {
    const value = selectValue(rounds[i]!);
    if (value == null || !Number.isFinite(value)) continue;
    points.push({ index: i, x: centers[i]!, y: scoreToY(value, dims) });
  }

  const linePaths: string[] = [];
  let segment: ChartPoint[] = [];
  const flushSegment = () => {
    if (segment.length >= 2) {
      linePaths.push(
        segment
          .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
          .join(" "),
      );
    }
    segment = [];
  };
  for (const point of points) {
    const prev = segment[segment.length - 1];
    if (prev != null && point.index !== prev.index + 1) flushSegment();
    segment.push(point);
  }
  flushSegment();

  return { points, linePaths };
}

export function computeLogsChartLayout(
  rounds: ChartScaleRound[],
  dims: ChartScaleDims,
): LogsChartLayout {
  const { bandWidth, centers } = bandCenters(rounds.length, dims);
  return { bandWidth, centers, ...buildSeries(rounds, centers, dims, alignmentScoreValue) };
}

export function xLabelStep(bandWidth: number, minPx = 60): number {
  if (!Number.isFinite(bandWidth) || bandWidth <= 0) return 1;
  return Math.max(1, Math.ceil(minPx / bandWidth));
}

export function showXLabel(index: number, count: number, step: number): boolean {
  const last = count - 1;
  if (index === last) return true;
  return index % step === 0 && last - index >= Math.ceil(step / 2);
}
