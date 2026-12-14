import { useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { CloudOff, Ellipsis, Pencil, ScrollText, Workflow } from "lucide-react";

import { useRunsWorkflowColumns } from "~/components/runs/runs-workflow-columns";
import { ScrollFade } from "~/components/scroll-fade";
import { Button } from "~/components/ui/atoms/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "~/components/ui/molecules/menu";
import { DataTable, type TableSort } from "~/components/ui/organisms/data-table";
import { publishedWorkflowHref } from "~/components/workflow/workflow-draft-entry-logic";
import type { WorkflowRunRollup } from "~/lib/workflows.mappers";

const LOGS_INDEX_ROW_MIN_WIDTH_CLASS = "min-w-[920px]";

const LOGS_INDEX_COUNT_COLORS = {
  cancelled: "var(--accent-dark-yellow)",
  waiting: "var(--accent-dark-yellow)",
};

/**
 * The list of workflows on the Run logs page, with each workflow's run counts
 * and last run. Clicking a row previews its latest run above the list, and
 * double-clicking it opens the workflow's runs. Each row's menu also opens the
 * runs or edits the workflow.
 */
export function LogsWorkflowIndex({
  rollups,
  onOpenWorkflow,
  workflowRunsHref,
  onPreviewWorkflow,
  previewWorkflowId,
  selectedWorkflowIds,
  onSelectedWorkflowIdsChange,
  filtersActive,
  unavailable = false,
  onClearFilters,
}: {
  rollups: WorkflowRunRollup[];
  onOpenWorkflow: (rollup: WorkflowRunRollup) => void;
  workflowRunsHref: (rollup: WorkflowRunRollup) => string;
  onPreviewWorkflow: (rollup: WorkflowRunRollup) => void;
  previewWorkflowId: string | null;
  selectedWorkflowIds: Set<string>;
  onSelectedWorkflowIdsChange: (next: Set<string>) => void;
  filtersActive: boolean;
  unavailable?: boolean;
  onClearFilters: () => void;
}) {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const columns = useRunsWorkflowColumns<WorkflowRunRollup>({
    countColors: LOGS_INDEX_COUNT_COLORS,
    lastRunWidth: "132px",
    showLastRunStatus: false,
  });
  const [sort, setSort] = useState<TableSort | null>(null);

  return (
    <ScrollFade className="min-h-0 flex-1 overflow-auto">
      <DataTable<WorkflowRunRollup>
        rows={rollups}
        rowKey={(rollup) => rollup.workflowId}
        columns={columns}
        ariaLabel={t("logs.workflows", "Workflows")}
        sort={sort}
        onSortChange={setSort}
        activate={{
          kind: "navigate",
          to: workflowRunsHref,
          onSelect: onPreviewWorkflow,
          ariaLabel: (rollup) =>
            t("logs.openWorkflowRuns", "Runs of {{name}}", {
              name: rollup.workflowName ?? t("logs.untitledWorkflow", "Untitled workflow"),
            }),
        }}
        activeRowKey={previewWorkflowId}
        selectable
        selected={selectedWorkflowIds}
        onSelectedChange={onSelectedWorkflowIdsChange}
        trailing={(rollup) => {
          const name = rollup.workflowName ?? t("logs.untitledWorkflow", "Untitled workflow");
          return (
            <Menu>
              <MenuTrigger asChild>
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label={`Workflow options: ${name}`}
                  className="size-7 rounded-[6px] text-[var(--text-muted)] opacity-0 group-hover/row:opacity-100 focus-within:opacity-100 data-[state=open]:opacity-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Ellipsis aria-hidden className="size-4" strokeWidth={1.4} absoluteStrokeWidth />
                </Button>
              </MenuTrigger>
              <MenuContent align="end">
                <MenuItem icon={<ScrollText />} onSelect={() => onOpenWorkflow(rollup)}>
                  {t("logs.openWorkflowRunsItem", "Open runs")}
                </MenuItem>
                <MenuItem
                  icon={<Pencil />}
                  onSelect={() => navigate(publishedWorkflowHref(rollup.workflowId))}
                >
                  {t("logs.editWorkflow", "Edit workflow")}
                </MenuItem>
              </MenuContent>
            </Menu>
          );
        }}
        rowMinWidthClass={LOGS_INDEX_ROW_MIN_WIDTH_CLASS}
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
    </ScrollFade>
  );
}
