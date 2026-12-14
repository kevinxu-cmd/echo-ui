import { useState, type CSSProperties } from "react";
import { Link } from "react-router";

import { cn } from "~/utils/cn";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/** Stripes for a segment that is waiting or partial; the overview's bars and charts share it. */
export const HATCH = "repeating-linear-gradient(115deg, transparent 0 2px, var(--hatch-ink) 2px 3px)";

/**
 * A segment's fill, its hatch when it is waiting, and the faint edge run marks
 * carry - drawn inset so it never changes the mark's size.
 */
export function segmentSurface(segment: { color: string; edge?: string; hatched?: boolean }): CSSProperties {
  return {
    backgroundColor: segment.color,
    backgroundImage: segment.hatched ? HATCH : undefined,
    boxShadow: segment.edge ? `inset 0 0 0 1px ${segment.edge}` : undefined,
  };
}

export interface MixBarSegment {
  key: string;
  label: string;
  count: number;
  color: string;
  /** The faint edge run marks carry; unset for marks drawn flat. */
  edge?: string;
  hatched?: boolean;
  meta?: string;
  to?: string;
  alwaysShow?: boolean;
}

export interface MixBarProps {
  segments: MixBarSegment[];
  ariaLabel: string;
  emptyLabel?: string;
  legendOnly?: boolean;
  fill?: boolean;
  className?: string;
}

function LegendChip({ segment }: { segment: MixBarSegment }) {
  const label = `${segment.label}: ${segment.count}${segment.meta ? `, ${segment.meta}` : ""}`;
  const body = (
    <>
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={segmentSurface(segment)}
        aria-hidden="true"
      />
      <span className="truncate text-small text-[var(--text-secondary)]">{segment.label}</span>
      <span className="shrink-0 text-small font-medium tabular-nums text-[var(--text-primary)]">
        {segment.count.toLocaleString("en-US")}
      </span>
    </>
  );

  const shared =
    "flex h-[24px] min-w-0 shrink-0 items-center gap-1.5 rounded-full border border-solid border-[var(--border-subtle)] px-2 no-underline";

  return segment.to ? (
    <Tooltip label={segment.meta}>
      <Link
        to={segment.to}
        aria-label={label}
        className={cn(
          shared,
          "transition-colors duration-fast ease-out hover:border-[var(--border-default)] hover:bg-[var(--row-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
        )}
      >
        {body}
      </Link>
    </Tooltip>
  ) : (
    <Tooltip label={segment.meta}>
      <div aria-label={label} className={shared}>
        {body}
      </div>
    </Tooltip>
  );
}

function BarRow({
  segment,
  peak,
  dimmed,
  onActivate,
  onDeactivate,
}: {
  segment: MixBarSegment;
  peak: number;
  dimmed: boolean;
  onActivate: () => void;
  onDeactivate: () => void;
}) {
  const label = `${segment.label}: ${segment.count}${segment.meta ? `, ${segment.meta}` : ""}`;
  const body = (
    <>
      <span className="w-[5.5rem] shrink-0 truncate text-small text-[var(--text-secondary)]">
        {segment.label}
      </span>
      <span
        className="relative h-[10px] min-w-0 flex-1 overflow-hidden rounded-[3px] bg-[var(--bg-tertiary)]"
        aria-hidden="true"
      >
        {segment.count > 0 ? (
          <span
            className="absolute inset-y-0 left-0 rounded-r-[4px]"
            style={{
              width: `${Math.max((segment.count / (peak || 1)) * 100, 2)}%`,
              ...segmentSurface(segment),
            }}
          />
        ) : null}
      </span>
      <span className="w-9 shrink-0 text-right text-small font-medium tabular-nums text-[var(--text-primary)]">
        {segment.count.toLocaleString("en-US")}
      </span>
    </>
  );

  const shared = cn(
    "flex min-w-0 items-center gap-2.5 rounded-[6px] px-1 py-[3px] no-underline transition-colors duration-fast ease-out",
    dimmed && "opacity-55",
  );

  return segment.to ? (
    <Tooltip label={segment.meta}>
      <Link
        to={segment.to}
        aria-label={label}
        onPointerEnter={onActivate}
        onPointerLeave={onDeactivate}
        className={cn(
          shared,
          "hover:bg-[var(--row-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
        )}
      >
        {body}
      </Link>
    </Tooltip>
  ) : (
    <Tooltip label={segment.meta}>
      <div
        aria-label={label}
        onPointerEnter={onActivate}
        onPointerLeave={onDeactivate}
        className={shared}
      >
        {body}
      </div>
    </Tooltip>
  );
}

/**
 * A breakdown of counts by kind, such as runs by status, with a row per kind
 * and a bar scaled to the largest. A row can link to the items it counts, and
 * hovering a row dims the others. With `legendOnly`, it shows the kinds as
 * chips instead, for a card that charts them another way.
 */
export function MixBar({
  segments,
  ariaLabel,
  emptyLabel,
  legendOnly = false,
  fill = false,
  className,
}: MixBarProps) {
  const [active, setActive] = useState<string | null>(null);

  const drawn = segments.filter((segment) => segment.count > 0);
  const rows = segments.filter((segment) => segment.count > 0 || segment.alwaysShow);
  const peak = drawn.reduce((n, segment) => Math.max(n, segment.count), 0);
  const empty = drawn.length === 0;

  return (
    <div
      className={cn("flex min-w-0 flex-col gap-2.5", fill && "h-full", className)}
      aria-label={ariaLabel}
      role="group"
    >
      {empty && emptyLabel ? (
        <p className="text-small text-[var(--text-muted)]">{emptyLabel}</p>
      ) : null}
      {rows.length === 0 ? null : legendOnly ? (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {rows.map((segment) => (
            <LegendChip key={segment.key} segment={segment} />
          ))}
        </div>
      ) : (
        <div className={cn("flex min-w-0 flex-col", fill && "h-full justify-around")}>
          {rows.map((segment) => (
            <BarRow
              key={segment.key}
              segment={segment}
              peak={peak}
              dimmed={active != null && active !== segment.key}
              onActivate={() => setActive(segment.key)}
              onDeactivate={() =>
                setActive((current) => (current === segment.key ? null : current))
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
