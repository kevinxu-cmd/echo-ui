import type { CSSProperties } from "react";

import { runStatusMark, type RunStatusChip } from "~/lib/workflow-view";
import { cn } from "~/utils/cn";

export const TIMELINE_BAR_MIN_PX = 8;

export function timelineBarSurface(chip: RunStatusChip, hatched: boolean, live = false): CSSProperties {
  const mark = runStatusMark(chip);
  const layers = [
    // Still running: the colour gathers toward the leading edge, where the work is.
    live ? `linear-gradient(90deg, transparent 35%, color-mix(in srgb, ${chip.color} 32%, transparent))` : null,
    hatched
      ? `repeating-linear-gradient(115deg, color-mix(in srgb, ${chip.color} 26%, transparent) 0 2px, transparent 2px 7px)`
      : null,
  ].filter(Boolean);
  return {
    backgroundColor: mark.fill,
    borderColor: mark.edge,
    backgroundImage: layers.length > 0 ? layers.join(", ") : undefined,
  };
}

/**
 * One step's bar on a run timeline, placed by percentage and colored by the
 * step's status. A waiting step's bar is hatched.
 */
export function TimelineBar({
  leftPct,
  widthPct,
  chip,
  hatched = false,
  live = false,
  className,
}: {
  leftPct: number;
  widthPct: number;
  chip: RunStatusChip;
  hatched?: boolean;
  /** The span is still running. */
  live?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn("absolute inset-y-0 block rounded-[6px] border border-solid", className)}
      style={{
        left: `${leftPct}%`,
        width: `${widthPct}%`,
        minWidth: `${TIMELINE_BAR_MIN_PX}px`,
        ...timelineBarSurface(chip, hatched, live),
      }}
      aria-hidden
    />
  );
}
