import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useElementWidth } from "~/lib/use-element-width";
import { formatDurationMs } from "~/lib/workflow-view";
import { cn } from "~/utils/cn";
import type { AxisTick, LaneScale } from "~/utils/run-lanes";

import { COMPRESSED_HATCH } from "./timeline-grid";
import { TIMELINE_MARK_PX, TimelineMark, type TimelineMarkSpec } from "./timeline-mark";
import { TimelineNowPill } from "./timeline-now-marker";
import { Tooltip } from "~/components/ui/molecules/tooltip";

const READING =
  "absolute top-1/2 -translate-y-1/2 text-[11px] leading-none tabular-nums text-[var(--text-muted)]";
/** Room a centred tick label needs beside the end label: half a "1m 20s" label plus a gap. */
const TICK_CLEARANCE_PX = 28;

/** Ticks fall on round numbers, so they read as such: "10s", not "10.0s". */
function tickReading(ms: number): string {
  return ms > 0 && ms < 60_000 && ms % 1000 === 0 ? `${ms / 1000}s` : formatDurationMs(ms);
}

/**
 * The time axis above a run timeline, with its tick readings, the total
 * duration, any recorded events as marks, and a Now pill while the run is in
 * progress. Stretches compressed to save room, where the run waited on a
 * person, are hatched.
 */
export function TimelineAxisHeader({
  scale,
  ticks,
  marks = [],
  inFlight = false,
  ruled = true,
}: {
  scale: LaneScale;
  ticks: readonly AxisTick[];
  marks?: readonly TimelineMarkSpec[];
  inFlight?: boolean;
  ruled?: boolean;
}) {
  const { t } = useTranslation("common");
  const totalLabel = formatDurationMs(scale.totalMs);
  const axisRef = useRef<HTMLDivElement>(null);
  const axisPx = useElementWidth(axisRef, 0);
  // A callback ref, because the end label is a different element once a live run finishes.
  const [endPx, setEndPx] = useState(0);
  const endRef = useCallback((el: HTMLSpanElement | null) => {
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setEndPx(el.offsetWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // The end label (the total, or the wider Now pill while the run is live) sits on the axis's
  // right end; a tick whose label would run under it is dropped. Until both are measured, all show.
  const shownTicks =
    axisPx > 0 && endPx > 0
      ? ticks.filter((tick) => (tick.pct / 100) * axisPx + TICK_CLEARANCE_PX <= axisPx - endPx)
      : ticks;

  return (
    <div
      ref={axisRef}
      className={cn(
        "relative h-7",
        ruled && "border-0 border-b border-solid border-[var(--border-subtle)]",
      )}
      role="group"
      aria-label={t("logs.timeAxis", "Time axis")}
    >
      {scale.segments
        .filter((s) => s.compressed)
        .map((s) => (
          <Tooltip
            key={s.fromMs}
            label={t("logs.waitedFor", "Waited {{duration}}", {
              duration: formatDurationMs(s.toMs - s.fromMs),
            })}
          >
            <span
              className="absolute inset-y-0"
              style={{
                left: `${s.startPct}%`,
                width: `${s.endPct - s.startPct}%`,
                background: COMPRESSED_HATCH,
              }}
              aria-hidden
            />
          </Tooltip>
        ))}
      <span className={`${READING} left-0 pl-1.5`}>0s</span>
      {shownTicks.map((tick) => (
        <span
          key={tick.ms}
          className={`${READING} -translate-x-1/2`}
          style={{ left: `${tick.pct}%` }}
        >
          {tickReading(tick.ms)}
        </span>
      ))}
      {marks.map((mark) => (
        <TimelineMark
          key={mark.id}
          pct={mark.pct}
          tone={mark.tone}
          title={mark.title}
          className="z-10"
          style={{ bottom: -(TIMELINE_MARK_PX / 2) - 0.5 }}
        />
      ))}
      {inFlight ? (
        <TimelineNowPill ref={endRef}>{totalLabel}</TimelineNowPill>
      ) : (
        <span ref={endRef} className={`${READING} right-0 pr-1.5`}>
          {totalLabel}
        </span>
      )}
    </div>
  );
}
