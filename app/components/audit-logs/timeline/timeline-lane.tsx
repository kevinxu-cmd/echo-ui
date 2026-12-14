import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";

import type { RunStatusChip } from "~/lib/workflow-view";
import {
  LANE_LABEL_GAP_PX,
  LANE_LABEL_INSET_PX,
  laneLabelPlacement,
  type LaneBar,
  type LaneLabelPlacement,
} from "~/utils/run-lanes";

import { TIMELINE_BAR_MIN_PX, TimelineBar } from "./timeline-bar";
import { TIMELINE_MARK_PX, TimelineMark, type TimelineMarkSpec } from "./timeline-mark";
import { Tooltip } from "~/components/ui/molecules/tooltip";

type TimelineLaneCount = { key: string; icon: LucideIcon; value: number; title: string };

export const TIMELINE_LANE_H = 40;
const BAR_H = 28;

const ICON_PX = 12;
const ICON_GAP_PX = 6;
const PARTS_GAP_PX = 10;

const barWidthCss = (bar: LaneBar) => `max(${bar.widthPct}%, ${TIMELINE_BAR_MIN_PX}px)`;

function labelBox(bar: LaneBar | null, placement: LaneLabelPlacement): CSSProperties {
  if (bar == null) return { left: 6 };
  const maxWidth = placement.maxWidthPx ?? undefined;
  if (placement.side === "inside") {
    return {
      left: `calc(${bar.leftPct}% + ${LANE_LABEL_INSET_PX}px)`,
      width: `calc(${barWidthCss(bar)} - ${2 * LANE_LABEL_INSET_PX}px)`,
      justifyContent: "space-between",
    };
  }
  if (placement.side === "after") {
    return {
      left: `calc(${bar.leftPct}% + ${barWidthCss(bar)} + ${LANE_LABEL_GAP_PX}px)`,
      maxWidth,
    };
  }
  return {
    right: `calc(${100 - bar.leftPct}% + ${LANE_LABEL_GAP_PX}px)`,
    maxWidth,
  };
}

/**
 * One row of a run timeline: a step's bar, with the step's icon, name, and
 * counts placed inside the bar or beside it, whichever fits, and any records
 * as marks. The whole row is a button.
 */
export function TimelineLane({
  bar,
  chip,
  hatched = false,
  icon: Icon,
  name,
  trailing,
  counts = [],
  marks = [],
  trackPx,
  ariaLabel,
  onClick,
}: {
  bar: LaneBar | null;
  chip: RunStatusChip;
  hatched?: boolean;
  icon: LucideIcon;
  name: string;
  trailing: string;
  counts?: readonly TimelineLaneCount[];
  marks?: readonly TimelineMarkSpec[];
  trackPx: number;
  ariaLabel: string;
  onClick: () => void;
}) {
  const nameRef = useRef<HTMLSpanElement>(null);
  const trailingRef = useRef<HTMLSpanElement>(null);
  const [labelPx, setLabelPx] = useState(0);
  const countsKey = counts.map((c) => `${c.key}:${c.value}`).join(",");

  useLayoutEffect(() => {
    const nameEl = nameRef.current;
    const trailingEl = trailingRef.current;
    if (nameEl == null || trailingEl == null) return;
    setLabelPx(ICON_PX + ICON_GAP_PX + nameEl.scrollWidth + PARTS_GAP_PX + trailingEl.offsetWidth);
  }, [name, trailing, countsKey, trackPx]);

  const placement: LaneLabelPlacement =
    bar == null
      ? { side: "after", maxWidthPx: null }
      : laneLabelPlacement({
          bar,
          trackPx,
          labelPx,
          minBarPx: TIMELINE_BAR_MIN_PX,
        });

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="group -mx-2 flex w-[calc(100%+16px)] items-center rounded-[10px] px-2 text-left transition-colors duration-fast ease-out hover:bg-[var(--row-hover)] focus-visible:bg-[var(--row-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      style={{ height: `${TIMELINE_LANE_H}px` }}
    >
      <span className="relative block w-full" style={{ height: `${BAR_H}px` }}>
        {bar != null ? (
          <TimelineBar
            leftPct={bar.leftPct}
            widthPct={bar.widthPct}
            chip={chip}
            hatched={hatched}
          />
        ) : null}
        <span
          className="absolute inset-y-0 flex min-w-0 max-w-full items-center"
          style={{ gap: `${PARTS_GAP_PX}px`, ...labelBox(bar, placement) }}
          data-side={bar != null ? placement.side : "untimed"}
        >
          <span className="flex min-w-0 items-center" style={{ gap: `${ICON_GAP_PX}px` }}>
            <Icon
              className="shrink-0"
              style={{ width: ICON_PX, height: ICON_PX, color: chip.color }}
              strokeWidth={2.25}
              aria-hidden
            />
            <span
              ref={nameRef}
              className="min-w-0 truncate text-small font-medium leading-4 text-[var(--text-primary)]"
            >
              {name}
            </span>
          </span>
          <span
            ref={trailingRef}
            className="flex shrink-0 items-center gap-2 text-[11px] leading-none tabular-nums text-[var(--text-secondary)]"
          >
            {counts.map(({ key, icon: CountIcon, value, title }) => (
              <Tooltip key={key} label={title}>
                <span className="flex items-center gap-[3px]">
                  <CountIcon className="size-[11px]" strokeWidth={2} aria-hidden />
                  {value}
                </span>
              </Tooltip>
            ))}
            {trailing}
          </span>
        </span>
        {marks.map((mark) => (
          <TimelineMark
            key={mark.id}
            pct={mark.pct}
            tone={mark.tone}
            title={mark.title}
            className="z-10"
            style={{ top: BAR_H - TIMELINE_MARK_PX / 2 - 1 }}
          />
        ))}
      </span>
    </button>
  );
}
