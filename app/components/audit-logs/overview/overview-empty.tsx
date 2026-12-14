import { CalendarSearch, ScrollText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { useTimeZone } from "~/hooks/use-time-zone";
import { useLogsTranslate, useRangeWording } from "~/components/audit-logs/use-range-wording";
import { EmptyState } from "~/components/ui/molecules/empty-state";
import {
  LOGS_RANGES,
  LOGS_RANGE_PARAM,
  rangeHref,
  rangeOptionLabel,
  resolveTimeZone,
  type LogsRange,
} from "~/utils/audit-logs-range";
import { logsTabPath } from "~/utils/audit-logs-tabs";

const ACTION =
  "flex h-8 shrink-0 items-center rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-small font-medium text-[var(--text-secondary)] no-underline transition-colors duration-fast ease-out hover:border-[var(--border-default)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

export function OverviewEmptyEver() {
  const { t } = useTranslation("common");
  const title = t("logs.emptyEverTitle", "No activity to audit yet");
  return (
    <EmptyState
      role="region"
      aria-label={title}
      surface="card"
      icon={<ScrollText strokeWidth={1.8} />}
      title={title}
      description={t(
        "logs.emptyEverBody",
        "Runs and chats appear here as soon as a workflow or an agent has run. Nothing is recorded before that.",
      )}
      actions={
        <>
          <Link to="/workflows" prefetch="intent" className={ACTION}>
            {t("logs.browseWorkflows", "Browse workflows")}
          </Link>
          <Link to="/chat" prefetch="intent" className={ACTION}>
            {t("logs.newChat", "New chat")}
          </Link>
        </>
      }
      className="min-h-0 min-w-0 flex-1"
    />
  );
}

function unscopedList(search: URLSearchParams, view: "chats" | "workflows"): string {
  const next = new URLSearchParams(search);
  next.delete(LOGS_RANGE_PARAM);
  next.delete("date_from");
  next.delete("date_to");
  next.delete("cursor");
  const qs = next.toString();
  return qs ? `${logsTabPath(view)}?${qs}` : logsTabPath(view);
}

export function OverviewEmptyPeriod({
  window,
  search,
}: {
  window: LogsRange;
  search: URLSearchParams;
}) {
  const { t } = useTranslation("common");
  const { t: logsT } = useLogsTranslate();
  const timeZone = useTimeZone();
  const period = useRangeWording(window, { timeZone: resolveTimeZone(search, timeZone) });
  const index = window.token
    ? LOGS_RANGES.findIndex((range) => range.value === window.token)
    : -1;
  const wider = index >= 0 ? LOGS_RANGES.slice(index + 1, index + 3) : LOGS_RANGES.slice(-2);

  const title = t("logs.emptyPeriodTitle", "Nothing to audit in {{period}}", {
    period: period.phrase,
  });

  return (
    <EmptyState
      role="region"
      aria-label={title}
      surface="card"
      icon={<CalendarSearch strokeWidth={1.8} />}
      title={title}
      description={
        wider.length > 0
          ? t(
              "logs.emptyPeriodWiderBody",
              "There is activity on this org, just none inside this window. Try a wider one.",
            )
          : t(
              "logs.emptyPeriodOlderBody",
              "There is activity on this org, but all of it is older than this window. The tables below are not date-scoped by default.",
            )
      }
      actions={
        wider.length > 0 ? (
          wider.map((range) => (
            <Link
              key={range.value}
              to={rangeHref(search, range.value)}
              prefetch="intent"
              className={ACTION}
            >
              {rangeOptionLabel(range.value, logsT)}
            </Link>
          ))
        ) : (
          <>
            <Link to={unscopedList(search, "workflows")} prefetch="intent" className={ACTION}>
              {t("logs.openWorkflowLogs", "Open workflow logs")}
            </Link>
            <Link to={unscopedList(search, "chats")} prefetch="intent" className={ACTION}>
              {t("logs.openChatLogs", "Open chat logs")}
            </Link>
          </>
        )
      }
      className="min-h-0 min-w-0 flex-1"
    />
  );
}
