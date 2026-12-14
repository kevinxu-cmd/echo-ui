import type { SeriesColumn, VizSegment } from "~/utils/audit-logs-overview";
import { cn } from "~/utils/cn";
import { segmentSurface } from "./mix-bar";
import { Tooltip } from "~/components/ui/molecules/tooltip";

const GAP = 2;

function pct(fraction: number): string {
  return `${Math.round(fraction * 10000) / 100}%`;
}

function a11y(ariaLabel: string | undefined) {
  return ariaLabel ? { role: "img" as const, "aria-label": ariaLabel } : { "aria-hidden": true };
}

interface MicroBarsProps {
  segments: readonly VizSegment[];
  height?: number;
  barWidth?: number;
  ariaLabel?: string;
  className?: string;
}

/**
 * Small bars for a mix of counts, one bar per kind in its color, scaled to the
 * largest, sized to sit in a stat tile or a table row. The other exports are
 * small charts of the same kind: `Meter`, `Gauge`, and `DistributionStrip`.
 */
export function MicroBars({
  segments,
  height = 22,
  barWidth = 10,
  ariaLabel,
  className,
}: MicroBarsProps) {
  const drawn = segments.filter((segment) => segment.count > 0);
  const peak = drawn.reduce((n, segment) => Math.max(n, segment.count), 0);

  return (
    <span
      {...a11y(ariaLabel)}
      className={cn("inline-flex shrink-0 items-end", className)}
      style={{ height, gap: GAP }}
    >
      {drawn.map((segment) => (
        <Tooltip key={segment.key} label={`${segment.label}: ${segment.count.toLocaleString("en-US")}`}>
          <span
            className="shrink-0 rounded-t-[2px]"
            style={{
              width: barWidth,
              height: Math.max((segment.count / (peak || 1)) * height, 3),
              ...segmentSurface(segment),
            }}
          />
        </Tooltip>
      ))}
    </span>
  );
}

interface MeterProps {
  ratio: number;
  color: string;
  width?: number;
  height?: number;
  ariaLabel?: string;
  className?: string;
}

/** A thin bar filled to a ratio, such as a failure rate. */
export function Meter({ ratio, color, width = 56, height = 8, ariaLabel, className }: MeterProps) {
  const clamped = Math.min(Math.max(Number.isFinite(ratio) ? ratio : 0, 0), 1);
  return (
    <span
      {...a11y(ariaLabel)}
      className={cn("block shrink-0 overflow-hidden rounded-full", className)}
      style={{
        width,
        height,
        backgroundColor: `color-mix(in srgb, ${color} 18%, var(--bg-tertiary))`,
      }}
    >
      <span
        className="block h-full rounded-full"
        style={{ width: pct(clamped), backgroundColor: color }}
      />
    </span>
  );
}

interface GaugeProps {
  ratio: number;
  color: string;
  width?: number;
  ariaLabel?: string;
  className?: string;
}

/** A half-circle gauge filled to a ratio, such as a success rate. */
export function Gauge({ ratio, color, width = 48, ariaLabel, className }: GaugeProps) {
  const clamped = Math.min(Math.max(Number.isFinite(ratio) ? ratio : 0, 0), 1);
  const stroke = Math.max(6, Math.round(width * 0.18));
  const radius = (width - stroke) / 2;
  const cy = radius + stroke / 2;
  const height = radius + stroke;
  const sweep = Math.PI * radius;
  const arc = `M ${stroke / 2} ${cy} A ${radius} ${radius} 0 0 1 ${width - stroke / 2} ${cy}`;

  return (
    <svg
      {...a11y(ariaLabel)}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn("block shrink-0 overflow-visible", className)}
      fill="none"
    >
      <path
        d={arc}
        stroke={`color-mix(in srgb, ${color} 18%, var(--bg-tertiary))`}
        strokeWidth={stroke}
        strokeLinecap="round"
      />
      {clamped > 0 ? (
        <path
          d={arc}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${sweep} ${sweep}`}
          strokeDashoffset={sweep * (1 - clamped)}
        />
      ) : null}
    </svg>
  );
}

interface DistributionStripProps {
  values: readonly number[];
  width?: number;
  height?: number;
  ariaLabel?: string;
  className?: string;
}

const DISTRIBUTION_BINS = 16;

function logBins(values: readonly number[]): number[] {
  const usable = values.filter((value) => Number.isFinite(value) && value > 0);
  if (usable.length === 0) return [];

  const logs = usable.map((value) => Math.log10(value));
  const min = Math.min(...logs);
  const max = Math.max(...logs);
  const bins = new Array<number>(DISTRIBUTION_BINS).fill(0);

  if (max - min <= 0) {
    bins[Math.floor(DISTRIBUTION_BINS / 2)] = usable.length;
    return bins;
  }

  for (const value of logs) {
    const index = Math.min(
      DISTRIBUTION_BINS - 1,
      Math.floor(((value - min) / (max - min)) * DISTRIBUTION_BINS),
    );
    bins[index] += 1;
  }
  return bins;
}

/** A tiny histogram of values on a log scale, such as run durations. */
export function DistributionStrip({
  values,
  width = 56,
  height = 14,
  ariaLabel,
  className,
}: DistributionStripProps) {
  const bins = logBins(values);
  const peak = bins.reduce((n, count) => Math.max(n, count), 0);

  return (
    <span
      {...a11y(ariaLabel)}
      className={cn("flex shrink-0 items-end gap-px", className)}
      style={{ width, height }}
    >
      {bins.map((count, index) => (
        <span
          key={index}
          className="min-w-0 flex-1 rounded-t-[2px]"
          style={{
            height: count === 0 ? 1 : Math.max((count / peak) * height, 2),
            backgroundColor: count === 0 ? "var(--bg-tertiary)" : "var(--text-disabled)",
          }}
        />
      ))}
    </span>
  );
}

interface MicroColumnsProps {
  columns: readonly SeriesColumn[];
  width?: number;
  height?: number;
  ariaLabel?: string;
  className?: string;
}

/**
 * One stacked column per period bucket, the activity chart in miniature:
 * statuses stack from the baseline in the chart's order, scaled to the busiest
 * bucket, and an empty bucket keeps a hairline so the run of days stays legible.
 */
export function MicroColumns({ columns, width = 72, height = 22, ariaLabel, className }: MicroColumnsProps) {
  const peak = columns.reduce((n, column) => Math.max(n, column.total), 0);
  return (
    <span
      {...a11y(ariaLabel)}
      className={cn("flex shrink-0 items-end gap-px", className)}
      style={{ width, height }}
    >
      {columns.map((column) => (
        <Tooltip key={column.start} label={`${column.fullLabel}: ${column.total.toLocaleString("en-US")}`}>
          <span className="flex h-full min-w-0 flex-1 flex-col-reverse">
            {column.total === 0 ? (
              <span className="h-px w-full bg-[var(--bg-tertiary)]" />
            ) : (
              column.segments
                .filter((segment) => segment.count > 0)
                .map((segment, index, drawn) => (
                  <span
                    key={segment.key}
                    className={cn("w-full shrink-0", index === drawn.length - 1 && "rounded-t-[2px]")}
                    style={{
                      height: Math.max((segment.count / (peak || 1)) * height, 1),
                      ...segmentSurface(segment),
                    }}
                  />
                ))
            )}
          </span>
        </Tooltip>
      ))}
    </span>
  );
}
