export type OverviewTranslate = (
  key: string,
  fallback: string,
  values?: Record<string, string | number>,
) => string;

export const fallbackTranslate: OverviewTranslate = (_key, fallback, values) =>
  fallback.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
    values?.[name] == null ? match : String(values[name]),
  );

export function compactNumber(value: number): string {
  if (!Number.isFinite(value)) return "-";
  const abs = Math.abs(value);
  if (abs < 10_000) return value.toLocaleString("en-US");
  const units = [
    { limit: 1e9, suffix: "B" },
    { limit: 1e6, suffix: "M" },
    { limit: 1e3, suffix: "K" },
  ] as const;
  for (const { limit, suffix } of units) {
    if (abs >= limit) {
      const scaled = value / limit;
      const digits = Math.abs(scaled) >= 100 ? 0 : 1;
      return `${scaled.toFixed(digits).replace(/\.0$/, "")}${suffix}`;
    }
  }
  return value.toLocaleString("en-US");
}

export function formatPercent(rate: number): string {
  if (!Number.isFinite(rate)) return "-";
  return `${(rate * 100).toFixed(1).replace(/\.0$/, "")}%`;
}

export function formatStartedAt(
  iso: string,
  now: number,
  timeZone: string,
  locale = "en-US",
): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  const yearOf = (ms: number) =>
    new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone }).format(ms);
  if (!locale.startsWith("en")) {
    return d.toLocaleString(locale, {
      year: yearOf(d.getTime()) === yearOf(now) ? undefined : "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    });
  }
  const date = d.toLocaleString("en-US", { month: "short", day: "numeric", timeZone });
  const time = d.toLocaleString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  });
  const year = yearOf(d.getTime());
  return `${date}${year === yearOf(now) ? "" : `, ${year}`}, ${time}`;
}
