import { useTranslation } from "react-i18next";

import { formatDurationMs, runStatusChip } from "~/lib/workflow-view";
import type { OrgRunStats } from "~/lib/workflows.mappers";

const STATUSES = ["succeeded", "failed", "running", "waiting", "cancelled", "rejected"] as const;

/**
 * The one-line run summary on the Runs page: the total, then a count for each
 * status that has any runs, each with its status dot, then the median
 * duration when there is one. It is a status region, so screen readers
 * announce it when it changes.
 */
export function RunsStatsBand({ stats }: { stats: OrgRunStats }) {
  const { t } = useTranslation("common");

  const labels: Record<(typeof STATUSES)[number], string> = {
    succeeded: t("runs.statSucceeded", "{{count}} succeeded", { count: stats.succeeded }),
    failed: t("runs.statFailed", "{{count}} failed", { count: stats.failed }),
    running: t("runs.statRunning", "{{count}} running", { count: stats.running }),
    waiting: t("runs.statWaiting", "{{count}} waiting", { count: stats.waiting }),
    cancelled: t("runs.statCancelled", "{{count}} cancelled", { count: stats.cancelled }),
    rejected: t("runs.statRejected", "{{count}} rejected", { count: stats.rejected }),
  };
  const segments: { key: string; label: string; color?: string }[] = STATUSES.filter(
    (status) => stats[status] > 0,
  ).map((status) => ({ key: status, label: labels[status], color: runStatusChip(status).color }));
  if (stats.medianDurationMs != null) {
    segments.push({
      key: "median",
      label: t("runs.statMedian", "median {{duration}}", {
        duration: formatDurationMs(stats.medianDurationMs),
      }),
    });
  }

  return (
    <p
      className="flex flex-wrap content-center items-center justify-center gap-x-1.5 gap-y-1 px-6 pb-1 text-small text-[var(--text-secondary)]"
      role="status"
    >
      <span className="font-medium tabular-nums text-[var(--text-primary)]">
        {t("runs.statTotal", "{{count}} runs", { count: stats.total })}
      </span>
      {segments.map((segment) => (
        <span key={segment.key} className="flex items-center gap-1.5">
          <span aria-hidden className="text-[var(--text-disabled)]">
            ·
          </span>
          {segment.color ? (
            <span
              aria-hidden
              className="size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: segment.color }}
            />
          ) : null}
          <span className="tabular-nums">{segment.label}</span>
        </span>
      ))}
    </p>
  );
}
