import { useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { CloudOff, Ellipsis, Pencil, ScrollText, Workflow } from "lucide-react";

import {
  logsRunsTableSort,
  runSortKeyForColumn,
  useLogsRunColumns,
} from "~/components/runs/logs-workflow-run-columns";
import { ScrollFade } from "~/components/scroll-fade";
import { Button } from "~/components/ui/atoms/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "~/components/ui/molecules/menu";
import { DataTable, type TableSort } from "~/components/ui/organisms/data-table";
import { publishedWorkflowHref } from "~/components/workflow/workflow-draft-entry-logic";
import type { RunSummary } from "~/lib/workflows.mappers";
import { runDetailPath, runSortHref, type WorkflowRunsQuery } from "~/utils/audit-logs-tabs";

const LOGS_RUNS_ROW_MIN_WIDTH_CLASS = "min-w-[1180px]";

/**
 * The table of a workflow's runs on the Run logs page. Clicking a row previews
 * the run's timeline above the table, and double-clicking it opens the run.
 * Sorting a column updates the page's address, rows can be selected, and a
 * button at the end of the table loads more runs.
 */
export function LogsWorkflowsTable({
  runs,
  query,
  sortPathname,
  selectedRunId,
  onSelectRun,
  selectedRunIds,
  onSelectedRunIdsChange,
  hasMore,
  loadingMore,
  onLoadMore,
  shownCount,
  matchedTotal,
  filtersActive,
  unavailable = false,
  onClearFilters,
}: {
  runs: RunSummary[];
  query: WorkflowRunsQuery;
  sortPathname: string;
  selectedRunId: string | null;
  onSelectRun: (run: RunSummary) => void;
  selectedRunIds: Set<string>;
  onSelectedRunIdsChange: (next: Set<string>) => void;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  shownCount: number;
  matchedTotal: number;
  filtersActive: boolean;
  unavailable?: boolean;
  onClearFilters: () => void;
}) {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const columns = useLogsRunColumns();

  const onSortChange = (next: TableSort) => {
    const field = runSortKeyForColumn(next.key);
    if (!field) return;
    navigate(runSortHref(searchParams, field, next.dir, sortPathname));
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ScrollFade className="min-h-0 flex-1 overflow-auto">
        <DataTable<RunSummary>
          rows={runs}
          rowKey={(run) => run.id}
          columns={columns}
          ariaLabel={t("nav.auditLogsWorkflowRuns", "Run logs")}
          sort={logsRunsTableSort(query)}
          onSortChange={onSortChange}
          activate={{
            kind: "navigate",
            to: (run) => runDetailPath(run.id, searchParams),
            onSelect: onSelectRun,
            ariaLabel: (run) =>
              `Run ${run.runNumber} of ${run.workflowName ?? t("logs.untitledWorkflow", "Untitled workflow")}`,
          }}
          activeRowKey={selectedRunId}
          selectable
          selected={selectedRunIds}
          onSelectedChange={onSelectedRunIdsChange}
          trailing={(run) => (
            <Menu>
              <MenuTrigger asChild>
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label={`Run options: run ${run.runNumber}`}
                  className="size-7 rounded-[6px] text-[var(--text-muted)] opacity-0 group-hover/row:opacity-100 focus-within:opacity-100 data-[state=open]:opacity-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Ellipsis aria-hidden className="size-4" strokeWidth={1.4} absoluteStrokeWidth />
                </Button>
              </MenuTrigger>
              <MenuContent align="end">
                <MenuItem icon={<ScrollText />} onSelect={() => navigate(runDetailPath(run.id, searchParams))}>
                  {t("logs.openRun", "Open run")}
                </MenuItem>
                <MenuItem
                  icon={<Pencil />}
                  onSelect={() => navigate(publishedWorkflowHref(run.workflowId))}
                >
                  {t("logs.editWorkflow", "Edit workflow")}
                </MenuItem>
              </MenuContent>
            </Menu>
          )}
          rowMinWidthClass={LOGS_RUNS_ROW_MIN_WIDTH_CLASS}
          empty={{
            icon: unavailable ? (
              <CloudOff strokeWidth={1.5} aria-hidden />
            ) : (
              <Workflow strokeWidth={1.5} aria-hidden />
            ),
            title: unavailable
              ? t("logs.runsUnavailable", "Run history is unavailable")
              : filtersActive
                ? t("logs.noRunsMatchFilters", "No runs match these filters")
                : t("logs.noWorkflowRunsYet", "No workflow runs yet"),
            body: unavailable
              ? t(
                  "logs.runsUnavailableBody",
                  "This backend does not serve the org-wide run list yet, so nothing here can be counted. Runs are still being recorded.",
                )
              : filtersActive
                ? t(
                    "logs.widenRunFilters",
                    "Try widening the date range, or clear the filters to see every run in the org.",
                  )
                : t(
                    "logs.workflowRunsHint",
                    "Every workflow run in your organization lands here, with the tools it called and the decisions people made.",
                  ),
            cta:
              !unavailable && filtersActive ? (
                <Button variant="outline" size="sm" onClick={onClearFilters}>
                  {t("logs.clearFilters", "Clear filters")}
                </Button>
              ) : undefined,
          }}
        />
        {hasMore ? (
          <div className="flex items-center justify-center gap-3 py-4">
            <Button variant="outline" size="sm" onClick={onLoadMore} disabled={loadingMore}>
              {loadingMore
                ? t("logs.loadingMoreRuns", "Loading more runs…")
                : t("logs.loadMoreRuns", "Load more runs")}
            </Button>
            <span className="text-small text-[var(--text-muted)]">
              {t("logs.shownOfTotal", "{{shown}} of {{total}}", {
                shown: shownCount,
                total: matchedTotal.toLocaleString("en-US"),
              })}
            </span>
          </div>
        ) : null}
      </ScrollFade>
    </div>
  );
}
