import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { RunStatusPill } from "~/components/runs/run-status-pill";
import { WorkflowGlyph } from "~/components/runs/workflow-glyph";
import {
  DateCell,
  EmptyValue,
  IdentityCell,
  PersonCell,
  TextCell,
  type ColumnDef,
  type TableSort,
} from "~/components/ui/organisms/data-table";
import type { RunSummary } from "~/lib/workflows.mappers";
import { formatCost, formatDurationMs, formatTokenCount, validDurationMs } from "~/lib/workflow-view";
import { defaultRunOrder, type RunSortKey, type RunSortOrder } from "~/components/runs/runs-url-state";

type WorkflowRunsQuery = { sort: RunSortKey; order: RunSortOrder };

const NUM_CLASS = "text-small font-medium tabular-nums text-[var(--text-secondary)]";

export const LOGS_RUNS_ROW_MIN_WIDTH_CLASS = "min-w-[1144px]";

const COLUMN_TO_RUN_SORT = {
  workflow: "workflow",
  status: "status",
  started: "created_at",
  duration: "duration",
} as const satisfies Record<string, WorkflowRunsQuery["sort"]>;

type SortableColumnKey = keyof typeof COLUMN_TO_RUN_SORT;

const RUN_SORT_TO_COLUMN: Record<WorkflowRunsQuery["sort"], SortableColumnKey> = {
  workflow: "workflow",
  status: "status",
  created_at: "started",
  duration: "duration",
};

export function runSortKeyForColumn(columnKey: string): WorkflowRunsQuery["sort"] | null {
  return columnKey in COLUMN_TO_RUN_SORT ? COLUMN_TO_RUN_SORT[columnKey as SortableColumnKey] : null;
}

export function logsRunsTableSort(query: Pick<WorkflowRunsQuery, "sort" | "order">): TableSort {
  return { key: RUN_SORT_TO_COLUMN[query.sort], dir: query.order };
}

function StepsCell({ run }: { run: RunSummary }) {
  if (run.nodeCount === 0) return <EmptyValue />;
  return (
    <span className={NUM_CLASS}>
      <span className={run.failedCount > 0 ? "text-[var(--accent-red)]" : undefined}>{run.succeededCount}</span>
      <span className="text-[var(--text-muted)]">/{run.nodeCount}</span>
    </span>
  );
}

export function useLogsRunColumns(): ColumnDef<RunSummary>[] {
  const { t } = useTranslation("common");
  return useMemo<ColumnDef<RunSummary>[]>(
    () => [
      {
        key: "workflow",
        label: t("logs.workflow", "Workflow"),
        width: "minmax(200px,1.6fr)",
        firstDir: defaultRunOrder("workflow"),
        cell: (run) => (
          <IdentityCell
            glyph={<WorkflowGlyph />}
            title={run.workflowName ?? t("logs.untitledWorkflow", "Untitled workflow")}
            subtitle={`${t("workflow.run", "Run")} ${run.runNumber} · ${run.triggerType}`}
          />
        ),
      },
      {
        key: "status",
        label: t("logs.status", "Status"),
        width: "112px",
        firstDir: defaultRunOrder("status"),
        cell: (run) => <RunStatusPill status={run.status} />,
      },
      {
        key: "steps",
        label: t("logs.steps", "Steps"),
        width: "72px",
        align: "end",
        sortable: false,
        cell: (run) => <StepsCell run={run} />,
      },
      {
        key: "tokens",
        label: t("logs.tokens", "Tokens"),
        width: "88px",
        align: "end",
        sortable: false,
        cell: (run) =>
          run.totalTokens == null ? <EmptyValue /> : <span className={NUM_CLASS}>{formatTokenCount(run.totalTokens)}</span>,
      },
      {
        key: "cost",
        label: t("logs.cost", "Cost"),
        width: "88px",
        align: "end",
        sortable: false,
        cell: (run) => (run.totalCost == null ? <EmptyValue /> : <span className={NUM_CLASS}>{formatCost(run.totalCost)}</span>),
      },
      {
        key: "actor",
        label: t("logs.startedBy", "Started by"),
        width: "128px",
        sortable: false,
        cell: (run) =>
          run.createdByName ? <PersonCell name={run.createdByName} /> : <TextCell>{t("common.unknown", "Unknown")}</TextCell>,
      },
      {
        key: "started",
        label: t("logs.started", "Started"),
        width: "132px",
        align: "end",
        firstDir: defaultRunOrder("created_at"),
        cell: (run) => <DateCell iso={new Date(run.createdAt).toISOString()} />,
      },
      {
        key: "duration",
        label: t("logs.duration", "Duration"),
        width: "96px",
        align: "end",
        firstDir: defaultRunOrder("duration"),
        cell: (run) => {
          const ms = validDurationMs(run);
          return ms == null ? <EmptyValue /> : <span className={NUM_CLASS}>{formatDurationMs(ms)}</span>;
        },
      },
    ],
    [t],
  );
}
