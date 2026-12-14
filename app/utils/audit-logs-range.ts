import {
  calendarRangeLabel,
  fallbackText,
  type LogsDateFormat,
  type LogsTranslate,
} from "~/utils/audit-logs-filters";
import { isValidTimeZone, zonedMidnightMs } from "~/utils/time-zones";

type LogsRangeToken = "1h" | "2h" | "24h" | "7d" | "30d";

export const LOGS_RANGE_PARAM = "range";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type LogsRangeOption = {
  value: LogsRangeToken;
  short: string;
  ms: number;
};

export const LOGS_RANGES: readonly LogsRangeOption[] = [
  { value: "1h", short: "1h", ms: HOUR },
  { value: "2h", short: "2h", ms: 2 * HOUR },
  { value: "24h", short: "24h", ms: DAY },
  { value: "7d", short: "7d", ms: 7 * DAY },
  { value: "30d", short: "30d", ms: 30 * DAY },
];

export const DEFAULT_LOGS_RANGE: LogsRangeToken = "7d";

function logsRangeOption(token: string | null | undefined): LogsRangeOption | null {
  return LOGS_RANGES.find((range) => range.value === token) ?? null;
}

export type LogsRange = {
  token: LogsRangeToken | null;
  dateFrom: string;
  dateTo: string;
  fromMs: number | null;
  toMs: number | null;
  explicit: boolean;
};

type Phrase = { key: string; fallback: string };

const RANGE_WORDING: Record<
  LogsRangeToken,
  { title: Phrase; phrase: Phrase; comparison: Phrase }
> = {
  "1h": {
    title: { key: "logs.lastHour", fallback: "Last hour" },
    phrase: { key: "logs.theLastHour", fallback: "the last hour" },
    comparison: { key: "logs.thePreviousHour", fallback: "the previous hour" },
  },
  "2h": {
    title: { key: "logs.last2Hours", fallback: "Last 2 hours" },
    phrase: { key: "logs.theLast2Hours", fallback: "the last 2 hours" },
    comparison: { key: "logs.thePrevious2Hours", fallback: "the previous 2 hours" },
  },
  "24h": {
    title: { key: "logs.last24Hours", fallback: "Last 24 hours" },
    phrase: { key: "logs.theLast24Hours", fallback: "the last 24 hours" },
    comparison: { key: "logs.thePrevious24Hours", fallback: "the previous 24 hours" },
  },
  "7d": {
    title: { key: "logs.last7Days", fallback: "Last 7 days" },
    phrase: { key: "logs.theLast7Days", fallback: "the last 7 days" },
    comparison: { key: "logs.thePrevious7Days", fallback: "the previous 7 days" },
  },
  "30d": {
    title: { key: "logs.last30Days", fallback: "Last 30 days" },
    phrase: { key: "logs.theLast30Days", fallback: "the last 30 days" },
    comparison: { key: "logs.thePrevious30Days", fallback: "the previous 30 days" },
  },
};

export type RangeWording = { title: string; phrase: string; comparison: string };

type RangeWordingFormat = LogsDateFormat & { now?: number };

export function rangeOptionLabel(token: LogsRangeToken, t: LogsTranslate = fallbackText): string {
  const { key, fallback } = RANGE_WORDING[token].title;
  return t(key, fallback);
}

export function rangeWording(range: LogsRange, format: RangeWordingFormat = {}): RangeWording {
  const t = format.t ?? fallbackText;
  if (range.token) {
    const words = RANGE_WORDING[range.token];
    return {
      title: t(words.title.key, words.title.fallback),
      phrase: t(words.phrase.key, words.phrase.fallback),
      comparison: t(words.comparison.key, words.comparison.fallback),
    };
  }
  if (range.dateFrom || range.dateTo) {
    const title = calendarRangeLabel(
      range.dateFrom,
      range.dateTo,
      new Date(format.now ?? Date.now()),
      format,
    );
    return {
      title,
      phrase: title,
      comparison: t("logs.thePeriodBefore", "the period before {{period}}", { period: title }),
    };
  }
  return {
    title: t("logs.allRecordedActivity", "All recorded activity"),
    phrase: t("logs.allRecordedActivityPhrase", "all recorded activity"),
    comparison: t("logs.thePreviousPeriod", "the previous period"),
  };
}

export const LOGS_TZ_PARAM = "tz";

/** The `tz` param when valid, else `fallback`: the viewer's zone, never the runtime's own. */
export function resolveTimeZone(search: URLSearchParams, fallback: string): string {
  const raw = search.get(LOGS_TZ_PARAM)?.trim();
  return raw && isValidTimeZone(raw) ? raw : fallback;
}

function nextIsoDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

function zonedDayEndMs(iso: string, tz: string): number | null {
  if (zonedMidnightMs(iso, tz) == null) return null;
  const next = zonedMidnightMs(nextIsoDay(iso), tz);
  return next == null ? null : next - 1;
}

export function resolveLogsRange(
  searchParams: URLSearchParams,
  now: number,
  fallback: LogsRangeToken | null = null,
  fallbackZone = "UTC",
): LogsRange {
  const token = searchParams.get(LOGS_RANGE_PARAM)?.trim() ?? "";
  const option = logsRangeOption(token);
  if (option) return relativeRange(option, now, true);

  const dateFrom = searchParams.get("date_from")?.trim() ?? "";
  const dateTo = searchParams.get("date_to")?.trim() ?? "";
  if (dateFrom || dateTo) {
    const tz = resolveTimeZone(searchParams, fallbackZone);
    return {
      token: null,
      dateFrom,
      dateTo,
      fromMs: dateFrom ? zonedMidnightMs(dateFrom, tz) : null,
      toMs: dateTo ? zonedDayEndMs(dateTo, tz) : null,
      explicit: true,
    };
  }

  const fallbackOption = logsRangeOption(fallback);
  if (fallbackOption) return relativeRange(fallbackOption, now, false);

  return {
    token: null,
    dateFrom: "",
    dateTo: "",
    fromMs: null,
    toMs: null,
    explicit: false,
  };
}

function relativeRange(option: LogsRangeOption, now: number, explicit: boolean): LogsRange {
  const from = now - option.ms;
  return {
    token: option.value,
    dateFrom: new Date(from).toISOString(),
    dateTo: new Date(now).toISOString(),
    fromMs: from,
    toMs: now,
    explicit,
  };
}

export function rangeHref(
  search: URLSearchParams,
  token: LogsRangeToken,
  pathname = "/audit-logs",
): string {
  const next = new URLSearchParams(search);
  next.set(LOGS_RANGE_PARAM, token);
  next.delete("date_from");
  next.delete("date_to");
  next.delete("cursor");
  return `${pathname}?${next.toString()}`;
}

export function rangeParams(range: LogsRange): Record<string, string> {
  if (range.token) return { [LOGS_RANGE_PARAM]: range.token };
  const params: Record<string, string> = {};
  if (range.dateFrom) params.date_from = range.dateFrom;
  if (range.dateTo) params.date_to = range.dateTo;
  return params;
}

export function rangeQuery(range: LogsRange, tz: string): { dateFrom?: string; dateTo?: string } {
  return {
    dateFrom: queryInstant(range.dateFrom, "start", tz),
    dateTo: queryInstant(range.dateTo, "end", tz),
  };
}

function queryInstant(bound: string, edge: "start" | "end", tz: string): string | undefined {
  if (!bound) return undefined;
  const instant = edge === "start" ? zonedMidnightMs(bound, tz) : zonedDayEndMs(bound, tz);
  if (instant == null) return bound;
  return new Date(instant).toISOString();
}


export function previousWindow(window: LogsRange): LogsRange | null {
  const { fromMs, toMs } = window;
  if (fromMs == null || toMs == null) return null;
  const span = toMs - fromMs;
  if (span <= 0) return null;
  return {
    ...window,
    token: null,
    explicit: true,
    fromMs: fromMs - span,
    toMs: fromMs,
    dateFrom: new Date(fromMs - span).toISOString(),
    dateTo: new Date(fromMs).toISOString(),
  };
}
