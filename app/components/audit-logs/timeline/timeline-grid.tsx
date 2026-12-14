import type { AxisTick, LaneScale } from "~/utils/run-lanes";

export const COMPRESSED_HATCH =
  "repeating-linear-gradient(115deg, var(--bg-tertiary) 0 1px, transparent 1px 6px)";

/**
 * The vertical gridlines behind a run timeline, with hatching over compressed
 * stretches.
 */
export function TimelineGrid({ scale, ticks }: { scale: LaneScale; ticks: readonly AxisTick[] }) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {scale.segments
        .filter((s) => s.compressed)
        .map((s) => (
          <span
            key={s.fromMs}
            className="absolute inset-y-0"
            style={{
              left: `${s.startPct}%`,
              width: `${s.endPct - s.startPct}%`,
              background: COMPRESSED_HATCH,
            }}
          />
        ))}
      <span className="absolute inset-y-0 left-0 w-px bg-[var(--border-subtle)]" />
      {ticks.map((tick) => (
        <span
          key={tick.ms}
          className="absolute inset-y-0 w-px bg-[var(--border-subtle)]"
          style={{ left: `${tick.pct}%` }}
        />
      ))}
      <span className="absolute inset-y-0 right-0 w-px bg-[var(--border-subtle)]" />
    </div>
  );
}
