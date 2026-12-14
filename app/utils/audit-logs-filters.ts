
import { timeZoneOffsetLabel } from "~/utils/time-zones";

/** YYYY-MM-DD of `date` as the calendar reads in `timeZone`. */
export function isoDateLocal(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(date);
}

export function normalizeDateRange(
  dateFrom: string,
  dateTo: string,
): { dateFrom: string; dateTo: string } {
  if (dateFrom && dateTo && dateFrom > dateTo) {
    return { dateFrom: dateTo, dateTo: dateFrom };
  }
  return { dateFrom, dateTo };
}

export type LogsTranslate = (
  key: string,
  fallback: string,
  values?: Record<string, string | number>,
) => string;

export const fallbackText: LogsTranslate = (_key, fallback, values) =>
  fallback.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
    values?.[name] == null ? match : String(values[name]),
  );

export type LogsDateFormat = {
  t?: LogsTranslate;
  locale?: string;
  timeZone?: string;
};

function yearIn(today: Date, timeZone = "UTC"): number {
  try {
    return Number(new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone }).format(today));
  } catch {
    return today.getUTCFullYear();
  }
}

export function formatFilterDate(iso: string, today: Date, format: LogsDateFormat = {}): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const sameYear = y === yearIn(today, format.timeZone);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(format.locale ?? "en-US", {
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
    timeZone: "UTC",
  });
}

export function calendarRangeLabel(
  dateFrom: string,
  dateTo: string,
  today: Date,
  format: LogsDateFormat = {},
): string {
  const t = format.t ?? fallbackText;
  if (dateFrom && dateTo) {
    return t("logs.rangeBetween", "{{from}} - {{to}}", {
      from: formatFilterDate(dateFrom, today, format),
      to: formatFilterDate(dateTo, today, format),
    });
  }
  if (dateFrom) {
    return t("logs.rangeFrom", "From {{date}}", { date: formatFilterDate(dateFrom, today, format) });
  }
  return t("logs.rangeUntil", "Until {{date}}", { date: formatFilterDate(dateTo, today, format) });
}

export function dateRangeChipLabel(
  dateFrom: string,
  dateTo: string,
  today: Date,
  timeZone?: string,
  format: Omit<LogsDateFormat, "timeZone"> = {},
): string {
  const zone = timeZone ? ` ${timeZoneOffsetLabel(timeZone)}` : "";
  return `${calendarRangeLabel(dateFrom, dateTo, today, { ...format, timeZone })}${zone}`;
}

export function searchChipQuery(q: string, maxChars = 24): string {
  const trimmed = q.trim();
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars - 1).trimEnd()}…`;
}

export type LogsFilterChip = {
  key: "q" | "agent" | "state" | "date" | "status";
  label: string;
};

export function workflowRunFilterChips(args: {
  q: string;
  status: string;
  statusLabel: string | null;
  dateFrom: string;
  dateTo: string;
  rangeLabel?: string | null;
  today: Date;
  timeZone?: string;
  t?: LogsTranslate;
  locale?: string;
}): LogsFilterChip[] {
  const t = args.t ?? fallbackText;
  const chips: LogsFilterChip[] = [];
  if (args.q.trim()) {
    chips.push({ key: "q", label: t("logs.chipSearch", "Search: \u201c{{query}}\u201d", { query: searchChipQuery(args.q) }) });
  }
  if (args.rangeLabel) {
    chips.push({ key: "date", label: args.rangeLabel });
  } else if (args.dateFrom || args.dateTo) {
    chips.push({
      key: "date",
      label: dateRangeChipLabel(args.dateFrom, args.dateTo, args.today, args.timeZone, {
        t,
        locale: args.locale,
      }),
    });
  }
  if (args.status) {
    chips.push({ key: "status", label: t("logs.chipStatus", "Status: {{status}}", { status: args.statusLabel ?? args.status }) });
  }
  return chips;
}

export function logsFilterChips(args: {
  q: string;
  agentId: string;
  agentName: string | null;
  state: string;
  stateLabel: string | null;
  dateFrom: string;
  dateTo: string;
  rangeLabel?: string | null;
  today: Date;
  timeZone?: string;
  t?: LogsTranslate;
  locale?: string;
}): LogsFilterChip[] {
  const t = args.t ?? fallbackText;
  const chips: LogsFilterChip[] = [];
  if (args.q.trim()) {
    chips.push({ key: "q", label: t("logs.chipSearch", "Search: \u201c{{query}}\u201d", { query: searchChipQuery(args.q) }) });
  }
  if (args.rangeLabel) {
    chips.push({ key: "date", label: args.rangeLabel });
  } else if (args.dateFrom || args.dateTo) {
    chips.push({
      key: "date",
      label: dateRangeChipLabel(args.dateFrom, args.dateTo, args.today, args.timeZone, {
        t,
        locale: args.locale,
      }),
    });
  }
  if (args.agentId) {
    chips.push({ key: "agent", label: t("logs.chipAgent", "Agent: {{agent}}", {
        agent: args.agentName ?? t("logs.unknownAgent", "Unknown agent"),
      }) });
  }
  if (args.state) {
    chips.push({ key: "state", label: t("logs.chipState", "State: {{state}}", { state: args.stateLabel ?? args.state }) });
  }
  return chips;
}
