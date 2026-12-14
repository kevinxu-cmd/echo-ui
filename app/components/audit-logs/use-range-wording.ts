import { useTranslation } from "react-i18next";

import type { LogsTranslate } from "~/utils/audit-logs-filters";
import { rangeWording, type LogsRange, type RangeWording } from "~/utils/audit-logs-range";

export function useLogsTranslate(): { t: LogsTranslate; locale: string } {
  const { t, i18n } = useTranslation("common");
  return {
    t: (key, fallback, values) => t(key, fallback, values),
    locale: i18n.resolvedLanguage ?? i18n.language ?? "en",
  };
}

export function useRangeWording(
  range: LogsRange,
  options: { timeZone?: string; now?: number } = {},
): RangeWording {
  const { t, locale } = useLogsTranslate();
  return rangeWording(range, { t, locale, ...options });
}
