import { useTranslation } from "react-i18next";

import { timelineBarSurface } from "~/components/audit-logs/timeline";
import type { WorkflowRunStatus } from "~/lib/workflows.mappers";
import { useRunStatusChip } from "~/components/runs/use-run-status-chip";

const LEGEND_STATUSES: readonly WorkflowRunStatus[] = [
  "succeeded",
  "failed",
  "running",
  "waiting",
  "cancelled",
  "rejected",
];

function isHatched(status: WorkflowRunStatus): boolean {
  return status === "waiting";
}

/**
 * The legend under a run timeline: a swatch for each run status, and, with
 * `marks`, the mark for a recorded event.
 */
export function RunStatusLegend({
  marks = false,
}: {
  marks?: boolean;
}) {
  const { t } = useTranslation("common");
  const statusChip = useRunStatusChip();
  return (
    <div
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1"
      aria-label={t("logs.runStatusLegend", "Run status legend")}
    >
      {LEGEND_STATUSES.map((status) => {
        const chip = statusChip(status);
        const hatched = isHatched(status);
        return (
          <div key={status} className="flex h-[15px] items-center gap-1.5">
            <span
              className="h-2.5 w-4 shrink-0 rounded-[3px] border border-solid"
              style={timelineBarSurface(chip, hatched)}
              aria-hidden
            />
            <span className="whitespace-nowrap text-[11px] leading-[15px] text-[var(--text-secondary)]">
              {chip.label}
            </span>
          </div>
        );
      })}
      {marks ? (
        <div className="flex h-[15px] items-center gap-1.5">
          <span
            className="mx-[3px] size-[7px] shrink-0 rotate-45 rounded-[1.5px] bg-[var(--text-secondary)]"
            aria-hidden
          />
          <span className="whitespace-nowrap text-[11px] leading-[15px] text-[var(--text-secondary)]">
            {t("logs.recordedEvent", "Recorded event")}
          </span>
        </div>
      ) : null}
    </div>
  );
}
