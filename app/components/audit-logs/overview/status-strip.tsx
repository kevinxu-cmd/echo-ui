import { useTranslation } from "react-i18next";

import { useRunStatusChip } from "~/components/runs/use-run-status-chip";
import { CHART_MARK, runStatusMark, type RunStatusChip } from "~/lib/workflow-view";
import type { WorkflowRunStatus } from "~/lib/workflows.mappers";
import { cn } from "~/utils/cn";
import { segmentSurface } from "./mix-bar";
import { Tooltip } from "~/components/ui/molecules/tooltip";

interface StatusStripProps {
  statuses: WorkflowRunStatus[];
  max?: number;
  className?: string;
}

function summarise(
  statuses: WorkflowRunStatus[],
  chipFor: (status: WorkflowRunStatus) => RunStatusChip,
): string {
  const counts = new Map<WorkflowRunStatus, number>();
  for (const status of statuses) counts.set(status, (counts.get(status) ?? 0) + 1);
  return [...counts.entries()]
    .map(([status, count]) => `${count} ${chipFor(status).label.toLowerCase()}`)
    .join(", ");
}

/**
 * A workflow's recent runs as a strip of small bars, one per run in its status
 * color, up to `max`. Waiting runs are hatched, and a short history is padded
 * with empty slots so strips line up.
 */
export function StatusStrip({ statuses, max = 20, className }: StatusStripProps) {
  const { t } = useTranslation("common");
  const chipFor = useRunStatusChip();
  const shown = statuses.slice(-max);
  const padding = Math.max(0, max - shown.length);

  return (
    <span
      className={cn("inline-flex items-center gap-[2px]", className)}
      role="img"
      aria-label={
        shown.length === 0
          ? t("logs.noRunsYet", "No runs yet")
          : t("logs.lastNRuns", "Last {{count}} runs: {{summary}}", {
              count: shown.length,
              summary: summarise(shown, chipFor),
            })
      }
    >
      {Array.from({ length: padding }, (_, index) => (
        <span
          key={`pad-${index}`}
          className="h-[14px] w-1 shrink-0 rounded-[2px] bg-[var(--bg-tertiary)]"
        />
      ))}
      {shown.map((status, index) => {
        const chip = chipFor(status);
        return (
          <Tooltip key={`run-${index}`} label={chip.label}>
            <span
              className="h-[14px] w-1 shrink-0 rounded-[2px]"
              style={segmentSurface({
                color: runStatusMark(chip, CHART_MARK).fill,
                edge: runStatusMark(chip, CHART_MARK).edge,
                hatched: status === "waiting",
              })}
            />
          </Tooltip>
        );
      })}
    </span>
  );
}
