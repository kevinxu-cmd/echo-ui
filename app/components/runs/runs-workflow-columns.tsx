import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import type { RunsWorkflowRow } from "~/components/runs/runs-live";
import { RunStatusPill } from "~/components/runs/run-status-pill";
import { WorkflowGlyph } from "~/components/runs/workflow-glyph";
import { Badge } from "~/components/ui/atoms/badge";
import {
  DateCell,
  EmptyValue,
  IdentityCell,
  NumberCell,
  type ColumnDef,
} from "~/components/ui/organisms/data-table";
import type { WorkflowRunRollup } from "~/lib/workflows.mappers";
import { formatDurationMs } from "~/lib/workflow-view";
import {
  failureRate,
  rollupCounts,
  troubledCount,
  type RollupCount,
} from "~/utils/workflow-rollups";

export const RUNS_WORKFLOW_ROW_MIN_WIDTH_CLASS = "min-w-[936px]";

const COUNT_COLOR: Record<RollupCount["key"], string> = {
  failed: "var(--accent-red)",
  rejected: "var(--accent-red)",
  cancelled: "var(--accent-yellow)",
  waiting: "var(--accent-yellow)",
  running: "var(--accent-blue)",
  pending: "var(--text-disabled)",
  succeeded: "var(--accent-green)",
};

type RunsWorkflowColumnRow = WorkflowRunRollup & Partial<Pick<RunsWorkflowRow, "lastRunStatus" | "unavailable">>;

type RunsWorkflowColumnsOptions = {
  countColors?: Partial<Record<RollupCount["key"], string>>;
  lastRunWidth?: string;
  showLastRunStatus?: boolean;
};

function CountRow({
  rollup,
  countColors,
}: {
  rollup: RunsWorkflowColumnRow;
  countColors?: Partial<Record<RollupCount["key"], string>>;
}) {
  const { t } = useTranslation("common");
  const counts = rollupCounts(rollup);
  if (counts.length === 0) return <EmptyValue />;
  const label: Record<RollupCount["key"], string> = {
    failed: t("logs.countFailed", "failed"),
    rejected: t("logs.countRejected", "rejected"),
    cancelled: t("logs.countCancelled", "cancelled"),
    waiting: t("logs.countWaiting", "waiting"),
    running: t("logs.countRunning", "running"),
    pending: t("logs.countPending", "pending"),
    succeeded: t("logs.countSucceeded", "ok"),
  };
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      {counts.map((entry) => (
        <Badge
          key={entry.key}
          variant="neutral"
          size="sm"
          className="shrink-0 border-transparent bg-[var(--bg-secondary)]"
        >
          <span
            className="size-[7px] shrink-0 rounded-full"
            style={{ backgroundColor: countColors?.[entry.key] ?? COUNT_COLOR[entry.key] }}
            aria-hidden
          />
          <span className="tabular-nums text-[var(--text-primary)]">{entry.count}</span>
          <span className="text-[var(--text-muted)]">{label[entry.key]}</span>
        </Badge>
      ))}
    </span>
  );
}

function LastRunCell({ rollup, showStatus }: { rollup: RunsWorkflowColumnRow; showStatus: boolean }) {
  if (rollup.lastRunAt == null) return <EmptyValue />;
  if (!showStatus) return <DateCell iso={new Date(rollup.lastRunAt).toISOString()} />;
  return (
    <span className="flex min-w-0 items-center justify-end gap-2">
      {rollup.lastRunStatus != null ? <RunStatusPill status={rollup.lastRunStatus} /> : null}
      <DateCell iso={new Date(rollup.lastRunAt).toISOString()} />
    </span>
  );
}

export function useRunsWorkflowColumns<R extends RunsWorkflowColumnRow = RunsWorkflowRow>(
  { countColors, lastRunWidth = "184px", showLastRunStatus = true }: RunsWorkflowColumnsOptions = {},
): ColumnDef<R>[] {
  const { t } = useTranslation("common");
  return useMemo<ColumnDef<R>[]>(() => {
    const rateSubtitle = (rollup: R): string | undefined => {
      const rate = failureRate(rollup);
      return rate != null && rate > 0 && rate < 1
        ? t("logs.failureRate", "{{pct}}% of finished runs ended badly", {
            pct: Math.round(rate * 100),
          })
        : undefined;
    };
    return [
      {
        key: "workflow",
        label: t("logs.workflow", "Workflow"),
        width: "minmax(224px,2fr)",
        compare: (a, b) => (a.workflowName ?? "").localeCompare(b.workflowName ?? ""),
        cell: (rollup) => (
          <IdentityCell
            glyph={<WorkflowGlyph />}
            title={rollup.workflowName ?? t("logs.untitledWorkflow", "Untitled workflow")}
            subtitle={rateSubtitle(rollup)}
          />
        ),
      },
      {
        key: "runs",
        label: t("logs.runs", "Runs"),
        width: "72px",
        align: "end",
        firstDir: "desc",
        compare: (a, b) => a.total - b.total,
        cell: (rollup) =>
          rollup.unavailable ? <EmptyValue /> : <NumberCell value={rollup.total} />,
      },
      {
        key: "outcomes",
        label: t("logs.outcomes", "Outcomes"),
        width: "minmax(192px,1.4fr)",
        firstDir: "desc",
        compare: (a, b) => {
          const rateA = failureRate(a) ?? 0;
          const rateB = failureRate(b) ?? 0;
          if (rateA !== rateB) return rateA - rateB;
          return troubledCount(a) - troubledCount(b);
        },
        cell: (rollup) => <CountRow rollup={rollup} countColors={countColors} />,
      },
      {
        key: "median",
        label: t("logs.medianDuration", "Median"),
        width: "96px",
        align: "end",
        firstDir: "desc",
        compare: (a, b) => (a.medianDurationMs ?? -1) - (b.medianDurationMs ?? -1),
        cell: (rollup) =>
          rollup.medianDurationMs == null ? (
            <EmptyValue />
          ) : (
            <span className="text-small font-medium tabular-nums text-[var(--text-secondary)]">
              {formatDurationMs(rollup.medianDurationMs)}
            </span>
          ),
      },
      {
        key: "lastRun",
        label: t("logs.lastRun", "Last run"),
        width: lastRunWidth,
        align: "end",
        firstDir: "desc",
        compare: (a, b) => (a.lastRunAt ?? 0) - (b.lastRunAt ?? 0),
        cell: (rollup) => <LastRunCell rollup={rollup} showStatus={showLastRunStatus} />,
      },
    ];
  }, [t, countColors, lastRunWidth, showLastRunStatus]);
}
