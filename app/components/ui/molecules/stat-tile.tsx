import type { HTMLAttributes, ReactNode } from "react";

import { DeltaPill, type DeltaPillProps } from "~/components/ui/molecules/delta-pill";
import { cn } from "~/utils/cn";

type StatTileDelta = Omit<DeltaPillProps, "className">;

export interface StatTileProps extends HTMLAttributes<HTMLDivElement> {
  /** Sentence-case label, no trailing colon ("Avg alignment score"). */
  label: string;
  /**
   * Preformatted value ("1,284", "12.9K", "72.8", "-"). Rendered in the
   * font's proportional figures on purpose - tabular-nums is for columns,
   * not big standalone numbers.
   */
  value: string;
  /** Small qualifier beside the label that scopes the stat ("30d", "filtered"). */
  qualifier?: string;
  /** A CSS color for the value, for when the color is the signal. */
  valueColor?: string;
  /**
   * A line of context under the value, such as the figure it compares against.
   * Pass `null` to keep the line's height with nothing in it, so the tiles in a
   * row stay aligned when only some of them have one.
   */
  sub?: ReactNode;
  /** A change since the previous period, drawn as a `DeltaPill` after the value. */
  delta?: StatTileDelta;
  /** A small chart, such as a sparkline, pinned to the right of the value. */
  spark?: ReactNode;
  /** Rendered after the value, such as a state chip. */
  children?: ReactNode;
}

/**
 * A single figure with its label, for a row of key numbers above a list or a
 * chart.
 *
 * Set the label in sentence case with no trailing colon, and pass `value`
 * already formatted, such as "1,284" or "12.9K". The value uses proportional
 * figures on purpose: tabular figures are for columns, not for big standalone
 * numbers.
 *
 * `qualifier` is the small text beside the label that scopes the figure, such
 * as a period ("30d") or "filtered". It is the difference between a number
 * and a number that means something. Anything after the value, such as a
 * state chip, goes in `children`.
 *
 * To show a trend, pass `delta` for the change since the previous period,
 * `spark` for a small chart at the tile's right edge, and `sub` for a line of
 * context under the value.
 *
 * Use `valueColor` only where the color is the signal, such as a failure count
 * above zero, and leave it alone otherwise: coloring every tile makes none of
 * them read. Tiles sit in a wrapping row, scoped by the same filters as the
 * content below them.
 */
export function StatTile({
  label,
  value,
  qualifier,
  valueColor,
  sub,
  delta,
  spark,
  children,
  className,
  ...props
}: StatTileProps) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-4 py-3",
        className,
      )}
      {...props}
    >
      <p className="flex min-w-0 items-baseline gap-1.5">
        <span className="truncate text-small font-medium leading-4 text-[var(--text-muted)]">
          {label}
        </span>
        {qualifier ? (
          <span className="shrink-0 text-[11px] font-medium leading-4 text-[var(--text-muted)]">
            {qualifier}
          </span>
        ) : null}
      </p>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span
          className="text-[24px] font-semibold leading-8 text-[var(--text-primary)]"
          style={valueColor ? { color: valueColor } : undefined}
        >
          {value}
        </span>
        {delta ? <DeltaPill {...delta} /> : null}
        {children}
        {spark ? <span className="ml-auto shrink-0">{spark}</span> : null}
      </div>
      {sub === undefined ? null : (
        <p className="min-h-4 truncate text-[11px] font-medium leading-4 text-[var(--text-muted)]">
          {sub}
        </p>
      )}
    </div>
  );
}
