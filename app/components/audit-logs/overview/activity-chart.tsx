import { useTranslation } from "react-i18next";
import { useState } from "react";

import { compactNumber } from "~/utils/audit-logs-format";
import { axisLabelStep, type SeriesColumn } from "~/utils/audit-logs-overview";
import { cn } from "~/utils/cn";
import { segmentSurface } from "./mix-bar";

const PLOT_HEIGHT = 88;

const AXIS_WIDTH = 28;

const EMPTY_COLUMN_HEIGHT = 2;

const COLUMN_MAX_WIDTH = 28;

interface ActivityChartProps {
  columns: SeriesColumn[];
  ariaLabel: string;
  className?: string;
}

function Tooltip({ column }: { column: SeriesColumn }) {
  const { t } = useTranslation("common");
  const bands = column.segments.filter((segment) => segment.count > 0);
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 w-max max-w-[200px] -translate-x-1/2 rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2 py-1.5 shadow-[var(--shadow-elevation-1)]"
    >
      <p className="text-[11px] font-medium leading-4 text-[var(--text-muted)]">
        {column.fullLabel}
      </p>
      {bands.length === 0 ? (
        <p className="text-small leading-4 text-[var(--text-secondary)]">{t("logs.noRuns", "No runs")}</p>
      ) : (
        bands.map((segment) => (
          <p key={segment.key} className="flex items-center gap-1.5 leading-4">
            <span
              className="h-2 w-2.5 shrink-0 rounded-[2px]"
              style={segmentSurface(segment)}
              aria-hidden
            />
            <span className="text-small font-medium tabular-nums text-[var(--text-primary)]">
              {segment.count.toLocaleString("en-US")}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">{segment.label}</span>
          </p>
        ))
      )}
    </div>
  );
}

/**
 * A column chart of runs over a period, one column per stretch of time,
 * stacked by status. Hovering or focusing a column shows its counts in a
 * tooltip, and the axis is labeled with the busiest column's total.
 */
export function ActivityChart({ columns, ariaLabel, className }: ActivityChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const max = columns.reduce((n, column) => Math.max(n, column.total), 0);
  const total = columns.reduce((n, column) => n + column.total, 0);
  const step = axisLabelStep(columns.length);
  const peak = columns.find((column) => column.total === max && max > 0);

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="flex min-w-0 items-stretch gap-2">
        <div
          className="flex shrink-0 flex-col justify-between text-right text-[11px] leading-none tabular-nums text-[var(--text-muted)]"
          style={{ width: AXIS_WIDTH, height: PLOT_HEIGHT }}
          aria-hidden
        >
          <span>{max > 0 ? compactNumber(max) : ""}</span>
          <span>0</span>
        </div>

        <div className="relative min-w-0 flex-1">
          {max > 0 ? (
            <span
              className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-[var(--border-subtle)]"
              aria-hidden
            />
          ) : null}
          <div
            role="group"
            aria-label={
              peak
                ? `${ariaLabel}. ${total} runs in total, peaking at ${max} in ${peak.fullLabel}.`
                : `${ariaLabel}. No runs in this period.`
            }
            className="flex min-w-0 items-end gap-[3px]"
            style={{ height: PLOT_HEIGHT }}
          >
            {columns.map((column, index) => {
              const bands = column.segments.filter((segment) => segment.count > 0);
              const height = max > 0 ? (column.total / max) * PLOT_HEIGHT : 0;
              return (
                <div
                  key={column.start}
                  tabIndex={0}
                  aria-label={`${column.fullLabel}: ${column.total} ${column.total === 1 ? "run" : "runs"}`}
                  onPointerEnter={() => setActive(index)}
                  onPointerLeave={() =>
                    setActive((current) => (current === index ? null : current))
                  }
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive((current) => (current === index ? null : current))}
                  className="relative flex h-full min-w-0 flex-1 cursor-default flex-col justify-end rounded-[3px] transition-colors duration-fast ease-out hover:bg-[var(--row-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  {active === index ? <Tooltip column={column} /> : null}
                  {column.total === 0 ? (
                    <span
                      className="mx-auto w-full rounded-[1px]"
                      style={{
                        height: EMPTY_COLUMN_HEIGHT,
                        maxWidth: COLUMN_MAX_WIDTH,
                        backgroundColor: "var(--bg-tertiary)",
                      }}
                      aria-hidden
                    />
                  ) : (
                    <span
                      className="mx-auto flex w-full flex-col-reverse"
                      style={{ maxWidth: COLUMN_MAX_WIDTH }}
                      aria-hidden
                    >
                      {bands.map((segment, bandIndex) => (
                        <span
                          key={segment.key}
                          className={cn(
                            "w-full",
                            bandIndex === bands.length - 1 && "rounded-t-[4px]",
                          )}
                          style={{
                            height: Math.max((segment.count / column.total) * height, 2),
                            ...segmentSurface(segment),
                          }}
                        />
                      ))}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div
        className="flex min-w-0 gap-[3px]"
        style={{ paddingLeft: AXIS_WIDTH + 8 }}
        aria-hidden
      >
        {columns.map((column, index) => (
          <span
            key={column.start}
            className="min-w-0 flex-1 truncate text-center text-[11px] leading-4 text-[var(--text-muted)]"
          >
            {index % step === 0 ? column.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
