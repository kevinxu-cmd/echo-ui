import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Filter, X } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/molecules/select";
import { useLogsTranslate } from "~/components/audit-logs/use-range-wording";
import { Button } from "~/components/ui/atoms/button";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/molecules/popover";
import { SearchInput } from "~/components/ui/molecules/search-input";
import type { LogEchoState } from "~/lib/audit-logs.types";
import {
  logsFilterChips,
  normalizeDateRange,
  workflowRunFilterChips,
  type LogsFilterChip,
} from "~/utils/audit-logs-filters";
import {
  LOGS_RANGES,
  LOGS_RANGE_PARAM,
  rangeOptionLabel,
  resolveLogsRange,
} from "~/utils/audit-logs-range";
import { timeZoneLabel, timeZoneSelectOptions } from "~/utils/time-zones";
import type { LogsSort } from "~/utils/audit-logs-list-sort";
import type { LogsTab } from "~/utils/audit-logs-tabs";
import { useRunStatusChip } from "~/components/runs/use-run-status-chip";
import { isImeComposing } from "~/lib/keyboard";

const RUN_STATUS_FILTER_OPTIONS = [
  "succeeded",
  "failed",
  "running",
  "waiting",
  "cancelled",
  "rejected",
] as const;

const LOG_ECHO_STATE_OPTIONS: { value: LogEchoState | ""; i18nKey: string; fallback: string }[] = [
  { value: "", i18nKey: "logs.allStates", fallback: "All states" },
  { value: "stable", i18nKey: "echo.stable", fallback: "Stable" },
  { value: "mildDrift", i18nKey: "echo.mildDrift", fallback: "Mild drift" },
  { value: "moderateDrift", i18nKey: "echo.moderateDrift", fallback: "Moderate drift" },
  { value: "severeDrift", i18nKey: "echo.severeDrift", fallback: "Severe drift" },
  { value: "assistantRefusal", i18nKey: "echo.assistantRefusal", fallback: "Assistant refusal" },
];

const LOGS_FILTER_CONTROL_CLASS =
  "h-8 w-full cursor-pointer rounded-[10px] border-[var(--border-subtle)] bg-[var(--bg-secondary)] font-medium hover:border-[var(--border-default)]";

const LOGS_DATE_INPUT_CLASS =
  "h-8 min-w-0 flex-1 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 text-small font-medium text-[var(--text-primary)] transition-colors duration-fast ease-out hover:border-[var(--border-default)] focus:border-[var(--border-default)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

const FIELD_LABEL_CLASS =
  "text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]";

type FilterDraft = {
  range: string;
  dateFrom: string;
  dateTo: string;
  tz: string;
  status: string;
  agentId: string;
  state: string;
};

/**
 * The search field and Filters button above an Audit Logs list. The search
 * applies on Enter. Filters opens a panel with a date range and time zone, then
 * the run status for runs, or the agent and Echo state for chats; it holds
 * what is picked until Apply, so the list changes once, and its button counts
 * the filters in use. Anything passed as `leading`, such as scope chips, sits
 * before the search.
 */
export function LogsFiltersBar({
  tab,
  pathname,
  agentOptions,
  initialQ,
  initialAgentId,
  initialState,
  initialStatus,
  initialDateFrom,
  initialDateTo,
  initialScope,
  currentSort,
  currentRunSort,
  onClearFilters,
  leading,
  now,
  timeZone,
}: {
  tab: LogsTab;
  pathname: string;
  agentOptions: { id: string; name: string }[];
  initialQ: string;
  initialAgentId: string;
  initialState: string;
  initialStatus: string;
  initialDateFrom: string;
  initialDateTo: string;
  initialScope?: string;
  currentSort: LogsSort | null;
  currentRunSort: { sort: string; order: string } | null;
  onClearFilters: () => void;
  leading?: ReactNode;
  now: number;
  timeZone: string;
}) {
  const isWorkflows = tab === "workflows";
  const { t } = useTranslation();
  const statusChip = useRunStatusChip();
  const { t: logsT, locale } = useLogsTranslate();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [q, setQ] = useState(initialQ);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const zoneOptions = useMemo(() => timeZoneSelectOptions(timeZone), [timeZone]);
  const rangeToken = searchParams.get(LOGS_RANGE_PARAM)?.trim() ?? "";

  const currentFilters = (): FilterDraft => ({
    range: rangeToken || (initialDateFrom || initialDateTo ? "custom" : "any"),
    dateFrom: initialDateFrom,
    dateTo: initialDateTo,
    tz: timeZone,
    status: initialStatus,
    agentId: initialAgentId,
    state: initialState,
  });

  const [draft, setDraft] = useState<FilterDraft>(currentFilters);
  const patchDraft = (patch: Partial<FilterDraft>) =>
    setDraft((previous) => ({ ...previous, ...patch }));
  const draftDirty = JSON.stringify(draft) !== JSON.stringify(currentFilters());
  const dateFromRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQ(initialQ);
  }, [initialQ]);

  useEffect(() => {
    setDraft(currentFilters());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    initialDateFrom,
    initialDateTo,
    initialAgentId,
    initialState,
    initialStatus,
    timeZone,
    rangeToken,
  ]);

  const applyFilters = (overrides: Record<string, string>) => {
    const params = new URLSearchParams();
    const next: Record<string, string> = {
      q: overrides.q ?? q,
      [LOGS_RANGE_PARAM]:
        overrides[LOGS_RANGE_PARAM] ?? (searchParams.get(LOGS_RANGE_PARAM)?.trim() ?? ""),
      date_from: overrides.date_from ?? initialDateFrom,
      date_to: overrides.date_to ?? initialDateTo,
      tz: overrides.tz ?? (searchParams.get("tz")?.trim() ?? ""),
      ...(isWorkflows
        ? { status: overrides.status ?? initialStatus }
        : {
            agent_id: overrides.agent_id ?? initialAgentId,
            state: overrides.state ?? initialState,
          }),
    };
    for (const [key, value] of Object.entries(next)) {
      if (value.trim()) params.set(key, value.trim());
    }
    if (initialScope) params.set("scope", initialScope);
    const sort = isWorkflows ? currentRunSort : currentSort;
    if (sort != null) {
      params.set("sort", sort.sort);
      params.set("order", sort.order);
    }
    navigate(`${pathname}?${params.toString()}`);
  };

  const today = new Date(now);
  const activeRange = resolveLogsRange(searchParams, now);
  const activeRangeLabel = activeRange.token ? rangeOptionLabel(activeRange.token, logsT) : null;
  const selected: string =
    activeRange.token ?? (initialDateFrom || initialDateTo ? "custom" : "any");
  const onRangeChange = (value: string) => {
    if (value === "custom") {
      patchDraft({ range: "custom" });
      dateFromRef.current?.focus();
      return;
    }
    patchDraft({ range: value, dateFrom: "", dateTo: "" });
  };

  const applyDraft = () => {
    const relative = draft.range !== "custom" && draft.range !== "any";
    const dates = normalizeDateRange(draft.dateFrom, draft.dateTo);
    applyFilters({
      [LOGS_RANGE_PARAM]: relative ? draft.range : "",
      date_from: relative ? "" : dates.dateFrom,
      date_to: relative ? "" : dates.dateTo,
      tz: draft.tz,
      ...(isWorkflows
        ? { status: draft.status }
        : { agent_id: draft.agentId, state: draft.state }),
    });
    setFiltersOpen(false);
  };

  const activeStateOption = LOG_ECHO_STATE_OPTIONS.find(
    (option) => option.value !== "" && option.value === initialState,
  );
  const chips = (
    isWorkflows
      ? workflowRunFilterChips({
          timeZone,
          q: initialQ,
          status: initialStatus,
          statusLabel: initialStatus ? statusChip(initialStatus as never).label : null,
          dateFrom: initialDateFrom,
          dateTo: initialDateTo,
          rangeLabel: activeRangeLabel,
          today,
          t: logsT,
          locale,
        })
      : logsFilterChips({
          timeZone,
          q: initialQ,
          agentId: initialAgentId,
          agentName: agentOptions.find((agent) => agent.id === initialAgentId)?.name ?? null,
          state: initialState,
          stateLabel: activeStateOption ? logsT(activeStateOption.i18nKey, activeStateOption.fallback) : null,
          dateFrom: initialDateFrom,
          dateTo: initialDateTo,
          rangeLabel: activeRangeLabel,
          today,
          t: logsT,
          locale,
        })
  ).filter((chip) => chip.key !== "status" && chip.key !== "state");

  const removeChip = (key: LogsFilterChip["key"]) => {
    if (key === "q") applyFilters({ q: "" });
    else if (key === "agent") applyFilters({ agent_id: "" });
    else if (key === "state") applyFilters({ state: "" });
    else if (key === "status") applyFilters({ status: "" });
    else applyFilters({ [LOGS_RANGE_PARAM]: "", date_from: "", date_to: "" });
  };

  const nestedFilterCount =
    (initialDateFrom || initialDateTo || activeRange.token ? 1 : 0) +
    (!isWorkflows && initialAgentId ? 1 : 0);

  return (
    <div className="shrink-0 bg-[var(--bg-primary)]">
      <form
        className="flex w-full flex-wrap items-center gap-2 px-2 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          applyFilters({ q });
        }}
      >
        {leading}
        <SearchInput
          className="min-w-[12rem] flex-1"
          value={q}
          onValueChange={setQ}
          placeholder={
            isWorkflows
              ? t("logs.searchWorkflowsPlaceholder", "Search workflows…")
              : t("logs.searchPlaceholder")
          }
          aria-label={
            isWorkflows
              ? t(
                  "logs.searchWorkflowRunsAria",
                  "Search workflow runs by workflow name (applies on Enter)",
                )
              : t("logs.searchSessionLogsAria", "Search session logs (applies on Enter)")
          }
          trailing={
            q.trim() !== initialQ.trim() ? (
              <kbd
                className="shrink-0 rounded-[6px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-1.5 font-mono tracking-mono text-[11px] font-normal leading-4 text-[var(--text-muted)]"
                aria-hidden
              >
                {t("logs.enterKey", "Enter")}
              </kbd>
            ) : null
          }
        />
        <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
          <PopoverTrigger
            aria-label={
              nestedFilterCount > 0
                ? t("logs.filtersNActive", "Filters ({{count}} active)", {
                    count: nestedFilterCount,
                  })
                : t("logs.filters", "Filters")
            }
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:border-[var(--border-default)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] data-[state=open]:border-[var(--border-default)] data-[state=open]:text-[var(--text-primary)]"
          >
            <Filter className="size-4 shrink-0" strokeWidth={2} aria-hidden />
            {nestedFilterCount > 0 ? (
              <span className="shrink-0 text-small font-medium tabular-nums" aria-hidden>
                {nestedFilterCount}
              </span>
            ) : null}
          </PopoverTrigger>
          <PopoverContent
            className="flex w-[264px] flex-col gap-3"
            aria-label={t("logs.filters", "Filters")}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !isImeComposing(e)) {
                e.preventDefault();
                applyDraft();
              }
            }}
          >
            <div className="flex flex-col gap-1.5">
              <span className={FIELD_LABEL_CLASS}>{t("logs.dateRange", "Date range")}</span>
              <Select value={draft.range} onValueChange={onRangeChange}>
                <SelectTrigger
                  size="sm"
                  aria-label={t("logs.dateRange", "Date range")}
                  className={LOGS_FILTER_CONTROL_CLASS}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">{t("logs.anyTime", "Any time")}</SelectItem>
                  {LOGS_RANGES.map((range) => (
                    <SelectItem key={range.value} value={range.value}>
                      {rangeOptionLabel(range.value, logsT)}
                    </SelectItem>
                  ))}
                  {selected === "custom" ? (
                    <SelectItem value="custom">{t("logs.customRange")}</SelectItem>
                  ) : null}
                </SelectContent>
              </Select>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={dateFromRef}
                  type="date"
                  value={draft.dateFrom}
                  max={draft.dateTo || undefined}
                  onChange={(e) => patchDraft({ dateFrom: e.target.value, range: "custom" })}
                  className={LOGS_DATE_INPUT_CLASS}
                  aria-label={t("logs.dateFrom", "Date from")}
                />
                <input
                  type="date"
                  value={draft.dateTo}
                  min={draft.dateFrom || undefined}
                  onChange={(e) => patchDraft({ dateTo: e.target.value, range: "custom" })}
                  className={LOGS_DATE_INPUT_CLASS}
                  aria-label={t("logs.dateTo", "Date to")}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className={FIELD_LABEL_CLASS}>{t("logs.timeZone", "Time zone")}</span>
                <Select value={draft.tz} onValueChange={(value) => patchDraft({ tz: value })}>
                  <SelectTrigger size="sm" aria-label={t("logs.timeZone", "Time zone")} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {zoneOptions.map((zone) => (
                      <SelectItem key={zone.value} value={zone.value}>
                        {timeZoneLabel(zone.value, now)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {isWorkflows ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <span className={FIELD_LABEL_CLASS}>{t("logs.status", "Status")}</span>
                  <Select
                    value={draft.status || "all"}
                    onValueChange={(value) =>
                      patchDraft({ status: value === "all" ? "" : value })
                    }
                  >
                    <SelectTrigger
                      size="sm"
                      aria-label={t("logs.runStatusFilter", "Run status filter")}
                      className={LOGS_FILTER_CONTROL_CLASS}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t("logs.allStatuses", "All statuses")}</SelectItem>
                      {RUN_STATUS_FILTER_OPTIONS.map((status) => (
                        <SelectItem key={status} value={status}>
                          {statusChip(status).label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-1.5">
                  <span className={FIELD_LABEL_CLASS}>{t("logs.agent", "Agent")}</span>
                  <Select
                    value={draft.agentId || "all"}
                    onValueChange={(value) =>
                      patchDraft({ agentId: value === "all" ? "" : value })
                    }
                  >
                    <SelectTrigger
                      size="sm"
                      aria-label={t("logs.agentFilter", "Agent filter")}
                      className={LOGS_FILTER_CONTROL_CLASS}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t("logs.allAgents")}</SelectItem>
                      {agentOptions.map((agent) => (
                        <SelectItem key={agent.id} value={agent.id}>
                          {agent.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className={FIELD_LABEL_CLASS}>{t("logs.echoState", "Echo state")}</span>
                  <Select
                    value={draft.state || "all"}
                    onValueChange={(value) => patchDraft({ state: value === "all" ? "" : value })}
                  >
                    <SelectTrigger
                      size="sm"
                      aria-label={t("logs.echoStateFilter", "Echo state filter")}
                      className={LOGS_FILTER_CONTROL_CLASS}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LOG_ECHO_STATE_OPTIONS.map((option) => (
                        <SelectItem key={option.fallback} value={option.value || "all"}>
                          {t(option.i18nKey, option.fallback)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
            <div className="flex items-center justify-between gap-2 border-t border-solid border-[var(--border-subtle)] pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setDraft(currentFilters())}
                disabled={!draftDirty}
                className="rounded-[8px] px-2.5 text-small text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {t("logs.resetFilters", "Reset")}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={applyDraft}
                className="rounded-[8px] px-3 text-small"
              >
                {t("logs.applyFilters", "Apply")}
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </form>
      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => removeChip(chip.key)}
              aria-label={t("logs.removeFilter", "Remove filter: {{label}}", { label: chip.label })}
              className="group inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] pl-2 pr-1 text-small font-medium text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:border-[var(--border-default)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              {chip.label}
              <X
                className="size-3 shrink-0 text-[var(--text-muted)] transition-colors duration-fast ease-out group-hover:text-[var(--text-primary)]"
                strokeWidth={2}
                aria-hidden
              />
            </button>
          ))}
          <button
            type="button"
            onClick={onClearFilters}
            className="cursor-pointer rounded-[6px] px-1.5 text-small font-medium text-[var(--text-muted)] transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            {t("common.clearAll")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
