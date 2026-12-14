import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";

import {
  MENU_SECTION_MAX_ROWS,
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuScroll,
  MenuTrigger,
} from "~/components/ui/molecules/menu";
import { SearchInput } from "~/components/ui/molecules/search-input";
import { triggerLabel } from "~/components/workflow/workflow-card-logic";
import { RUN_STATUS_NAMES, type WorkflowRunStatus } from "~/lib/workflows.mappers";
import { MenuFilterInput } from "~/components/runs/menu-filter-input";
import {
  DEFAULT_RANGE,
  RUN_GRAINS,
  RUN_RANGES,
  RUN_TRIGGER_VALUES,
  toggleValue,
  type RunGrain,
  type RunRange,
  type RunsQueryState,
} from "~/components/runs/runs-url-state";
import { useRunStatusChip } from "~/components/runs/use-run-status-chip";

export type FilterWorkflow = { id: string; name: string };

/** English fallbacks; the menus read `runs.grain.<grain>` and `runs.range.<range>`. */
const GRAIN_LABEL: Record<RunGrain, string> = {
  workflow: "By workflow",
  run: "By run",
};

const RANGE_LABEL: Record<RunRange, string> = {
  "24h": "Last 24 hours",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  all: "All time",
};

function FilterMenu({
  label,
  value,
  more = 0,
  sizeTo,
  menuWidth = "narrow",
  active,
  children,
}: {
  label: string;
  value: string;
  more?: number;
  sizeTo?: readonly string[];
  menuWidth?: "narrow" | "wide";
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={
            active
              ? "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-solid border-[var(--border-strong)] bg-[var(--bg-secondary)] px-2.5 text-small font-medium text-[var(--text-primary)] transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              : "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-solid border-border-subtle bg-[var(--bg-secondary)] px-2.5 text-small font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-default)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          }
        >
          {sizeTo ? (
            <span className="grid text-left">
              {sizeTo.map((option) => (
                <span
                  key={option}
                  aria-hidden={option !== value}
                  className={
                    option === value ? "col-start-1 row-start-1" : "invisible col-start-1 row-start-1"
                  }
                >
                  {option}
                </span>
              ))}
            </span>
          ) : (
            <span className="max-w-[200px] truncate">{value}</span>
          )}
          {more > 0 ? <span className="shrink-0 tabular-nums">+{more}</span> : null}
          <ChevronDown className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
        </button>
      </MenuTrigger>
      <MenuContent
        align="start"
        className={menuWidth === "wide" ? "w-[320px] rounded-[12px]" : "w-[220px] rounded-[12px]"}
      >
        {children}
      </MenuContent>
    </Menu>
  );
}

function readBack(
  picked: readonly string[],
  labelFor: (value: string) => string,
  anyLabel: string,
): { value: string; more: number } {
  if (picked.length === 0) return { value: anyLabel, more: 0 };
  return { value: labelFor(picked[0]), more: picked.length - 1 };
}

/**
 * The filter bar above the Runs table: a search field, then menus that group
 * the rows by workflow or by run and filter them by workflow, status, trigger,
 * and date range, ending in a count of what matches. Each menu's chip reads
 * back its choice, such as "Failed +1", and a chip with an active filter gets a
 * stronger border.
 *
 * It is controlled: `state` holds the current query, and `onChange` receives
 * each change as a patch. The search field waits 300 ms after typing stops
 * before it calls `onChange`. The workflow menu adds a filter field when there
 * are more than ten workflows.
 */
export function RunsFilterBar({
  state,
  workflows,
  total,
  onChange,
}: {
  /** The current query: grouping, search text, filters, and date range. */
  state: RunsQueryState;
  /** The workflows the workflow menu offers. */
  workflows: readonly FilterWorkflow[];
  /** The number of rows that match, for the count at the end of the bar. */
  total: number;
  /** Receives each change as a patch of the query. */
  onChange: (patch: Partial<Omit<RunsQueryState, "page">>) => void;
}) {
  const { t } = useTranslation("common");
  const chipFor = useRunStatusChip();
  const [workflowQuery, setWorkflowQuery] = useState("");
  const grainLabel = (grain: RunGrain) => t(`runs.grain.${grain}`, GRAIN_LABEL[grain]);
  const rangeLabel = (range: RunRange) => t(`runs.range.${range}`, RANGE_LABEL[range]);

  const pickedWorkflowIds = new Set(state.workflowIds);
  const knownPicks = workflows.filter((workflow) => pickedWorkflowIds.has(workflow.id));
  const unknownPicks = state.workflowIds.length - knownPicks.length;
  const workflowChip =
    knownPicks.length > 0
      ? { value: knownPicks[0].name, more: state.workflowIds.length - 1 }
      : unknownPicks > 0
        ? {
            value:
              unknownPicks === 1
                ? t("runs.workflowCount_one", "1 workflow")
                : t("runs.workflowCount_other", "{{count}} workflows", { count: unknownPicks }),
            more: 0,
          }
        : { value: t("runs.allWorkflows", "All workflows"), more: 0 };
  const statusChip = readBack(
    RUN_STATUS_NAMES.filter((status) => state.statuses.includes(status)),
    (status) => chipFor(status as WorkflowRunStatus).label,
    t("runs.allStatuses", "Any status"),
  );
  const triggerChip = readBack(
    RUN_TRIGGER_VALUES.filter((kind) => state.triggers.includes(kind)),
    triggerLabel,
    t("runs.allTriggers", "Any trigger"),
  );
  const filteredWorkflows = workflowQuery.trim()
    ? workflows.filter((workflow) =>
        workflow.name.toLowerCase().includes(workflowQuery.trim().toLowerCase()),
      )
    : workflows;

  const searchLabel =
    state.grain === "workflow"
      ? t("runs.filterWorkflows", "Filter workflows")
      : t("runs.filterRuns", "Filter runs");

  return (
    <div className="flex flex-wrap items-center gap-2 px-6 py-4">
      <SearchInput
        className="min-w-[180px] flex-1 sm:max-w-[260px]"
        value={state.q}
        onValueChange={(q) => onChange({ q })}
        debounce={300}
        placeholder={searchLabel}
        aria-label={searchLabel}
      />

      <FilterMenu
        label={t("runs.filterByGrain", "Group rows")}
        value={grainLabel(state.grain)}
        sizeTo={RUN_GRAINS.map(grainLabel)}
        active={false}
      >
        <MenuRadioGroup
          value={state.grain}
          onValueChange={(value) => onChange({ grain: value as RunGrain })}
        >
          {RUN_GRAINS.map((grain) => (
            <MenuRadioItem key={grain} value={grain}>
              {grainLabel(grain)}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </FilterMenu>

      <FilterMenu
        label={t("runs.filterByWorkflow", "Filter by workflow")}
        value={workflowChip.value}
        more={workflowChip.more}
        menuWidth="wide"
        active={state.workflowIds.length > 0}
      >
        {workflows.length > MENU_SECTION_MAX_ROWS ? (
          <MenuFilterInput value={workflowQuery} onChange={setWorkflowQuery} />
        ) : null}
        <MenuScroll>
          <MenuCheckboxItem
            checked={state.workflowIds.length === 0}
            onCheckedChange={() => onChange({ workflowIds: [] })}
          >
            {t("runs.allWorkflows", "All workflows")}
          </MenuCheckboxItem>
          {filteredWorkflows.map((workflow) => (
            <MenuCheckboxItem
              key={workflow.id}
              checked={pickedWorkflowIds.has(workflow.id)}
              onCheckedChange={() =>
                onChange({ workflowIds: toggleValue(state.workflowIds, workflow.id) })
              }
            >
              {workflow.name}
            </MenuCheckboxItem>
          ))}
        </MenuScroll>
      </FilterMenu>

      <FilterMenu
        label={t("runs.filterByStatus", "Filter by status")}
        value={statusChip.value}
        more={statusChip.more}
        active={state.statuses.length > 0}
      >
        <MenuCheckboxItem
          checked={state.statuses.length === 0}
          onCheckedChange={() => onChange({ statuses: [] })}
        >
          {t("runs.allStatuses", "Any status")}
        </MenuCheckboxItem>
        {RUN_STATUS_NAMES.map((status) => (
          <MenuCheckboxItem
            key={status}
            checked={state.statuses.includes(status)}
            onCheckedChange={() => onChange({ statuses: toggleValue(state.statuses, status) })}
          >
            {chipFor(status).label}
          </MenuCheckboxItem>
        ))}
      </FilterMenu>

      <FilterMenu
        label={t("runs.filterByTrigger", "Filter by trigger")}
        value={triggerChip.value}
        more={triggerChip.more}
        active={state.triggers.length > 0}
      >
        <MenuCheckboxItem
          checked={state.triggers.length === 0}
          onCheckedChange={() => onChange({ triggers: [] })}
        >
          {t("runs.allTriggers", "Any trigger")}
        </MenuCheckboxItem>
        {RUN_TRIGGER_VALUES.map((kind) => (
          <MenuCheckboxItem
            key={kind}
            checked={state.triggers.includes(kind)}
            onCheckedChange={() => onChange({ triggers: toggleValue(state.triggers, kind) })}
          >
            {triggerLabel(kind)}
          </MenuCheckboxItem>
        ))}
      </FilterMenu>

      <FilterMenu
        label={t("runs.filterByRange", "Filter by date range")}
        value={rangeLabel(state.range)}
        active={state.range !== DEFAULT_RANGE}
      >
        <MenuRadioGroup
          value={state.range}
          onValueChange={(value) => onChange({ range: value as RunRange })}
        >
          {RUN_RANGES.map((range) => (
            <MenuRadioItem key={range} value={range}>
              {rangeLabel(range)}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </FilterMenu>

      <span className="ml-auto shrink-0 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
        {state.grain === "workflow"
          ? total === 1
            ? t("runs.resultCountWorkflows_one", "1 workflow")
            : t("runs.resultCountWorkflows_other", "{{count}} workflows", { count: total })
          : total === 1
            ? t("runs.resultCount_one", "1 run")
            : t("runs.resultCount_other", "{{count}} runs", { count: total })}
      </span>
    </div>
  );
}
