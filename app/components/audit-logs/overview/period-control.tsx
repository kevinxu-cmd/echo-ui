import { CalendarDays, ChevronDown } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";

import { useTimeZone } from "~/hooks/use-time-zone";
import { OVERVIEW_TRIGGER } from "~/components/audit-logs/overview/control-trigger";
import { useLogsTranslate, useRangeWording } from "~/components/audit-logs/use-range-wording";
import { Button } from "~/components/ui/atoms/button";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "~/components/ui/molecules/menu";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/molecules/popover";
import { normalizeDateRange } from "~/utils/audit-logs-filters";
import { isoDateLocal } from "~/utils/audit-logs-filters";
import {
  LOGS_RANGES,
  rangeHref,
  rangeOptionLabel,
  resolveTimeZone,
  type LogsRange,
} from "~/utils/audit-logs-range";
import { isImeComposing } from "~/lib/keyboard";

const DATE_INPUT =
  "h-8 min-w-0 flex-1 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 text-small font-medium text-[var(--text-primary)] transition-colors duration-fast ease-out hover:border-[var(--border-default)] focus:border-[var(--border-default)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

/**
 * The Overview's period picker: a menu of preset periods and a custom range,
 * which opens a popover with start and end dates. Choosing a period updates
 * the page's address.
 */
export function PeriodControl({
  search,
  window,
  now,
}: {
  search: URLSearchParams;
  window: LogsRange;
  now: number;
}) {
  const { t } = useTranslation("common");
  const timeZone = useTimeZone();
  const { t: logsT } = useLogsTranslate();
  const period = useRangeWording(window, { now, timeZone: resolveTimeZone(search, timeZone) });
  const navigate = useNavigate();
  const [customOpen, setCustomOpen] = useState(false);
  const customPending = useRef(false);
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");

  const active = window.token;
  const custom = window.explicit && window.token == null;

  const canApplyDraft =
    (draftFrom !== "" || draftTo !== "") &&
    (draftFrom !== (custom ? window.dateFrom : "") || draftTo !== (custom ? window.dateTo : ""));

  const applyDraft = () => {
    applyCustom(draftFrom, draftTo);
    setCustomOpen(false);
  };

  const applyCustom = (dateFrom: string, dateTo: string) => {
    const range = normalizeDateRange(dateFrom, dateTo);
    const next = new URLSearchParams(search);
    next.delete("range");
    next.delete("cursor");
    if (range.dateFrom) next.set("date_from", range.dateFrom);
    else next.delete("date_from");
    if (range.dateTo) next.set("date_to", range.dateTo);
    else next.delete("date_to");
    navigate(`/audit-logs?${next.toString()}`);
  };

  const today = isoDateLocal(new Date(now), timeZone);

  return (
    <div className="flex shrink-0 items-center" role="group" aria-label={t("logs.overviewPeriod", "Overview period")}>
      <Menu modal={false}>
        <MenuTrigger aria-label={t("logs.period", "Period")} className={OVERVIEW_TRIGGER}>
          <CalendarDays className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
          <span className="max-w-[14rem] truncate">{period.title}</span>
          <ChevronDown className="size-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden />
        </MenuTrigger>
        <MenuContent
          align="end"
          onCloseAutoFocus={(event) => {
            if (!customPending.current) return;
            customPending.current = false;
            event.preventDefault();
            setCustomOpen(true);
          }}
        >
          {LOGS_RANGES.map((option) => (
            <MenuItem
              key={option.value}
              asChild
              aria-checked={active === option.value}
              selected={active === option.value}
            >
              <Link to={rangeHref(search, option.value)} prefetch="intent">
                {rangeOptionLabel(option.value, logsT)}
              </Link>
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuItem
            aria-checked={custom}
            selected={custom}
            onSelect={() => {
              customPending.current = true;
            }}
          >
            {t("logs.customRangeEllipsis", "Custom range…")}
          </MenuItem>
        </MenuContent>
      </Menu>

      <Popover
        open={customOpen}
        onOpenChange={(open) => {
          if (open) {
            setDraftFrom(custom ? window.dateFrom : "");
            setDraftTo(custom ? window.dateTo : "");
          }
          setCustomOpen(open);
        }}
      >
        <PopoverTrigger aria-hidden tabIndex={-1} className="size-0" />
        <PopoverContent align="end" className="w-[17rem]">
          <div
            className="flex flex-col gap-2"
            onKeyDown={(event) => {
              if (event.key !== "Enter" || isImeComposing(event) || !canApplyDraft) return;
              event.preventDefault();
              applyDraft();
            }}
          >
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {t("logs.customRange", "Custom range")}
            </span>
            <div className="flex items-center gap-2">
              <input
                type="date"
                autoFocus
                value={draftFrom}
                max={draftTo || today}
                onChange={(event) => setDraftFrom(event.target.value)}
                className={DATE_INPUT}
                aria-label={t("logs.dateFrom", "Date from")}
              />
              <input
                type="date"
                value={draftTo}
                min={draftFrom || undefined}
                max={today}
                onChange={(event) => setDraftTo(event.target.value)}
                className={DATE_INPUT}
                aria-label={t("logs.dateTo", "Date to")}
              />
            </div>
            <div className="flex items-center justify-end">
              <Button size="sm" disabled={!canApplyDraft} onClick={applyDraft} className="rounded-[8px] px-3 text-small">
                {t("logs.apply", "Apply")}
              </Button>
            </div>
            <p className="text-[11px] leading-4 text-[var(--text-muted)]">
              {t("logs.bothDaysIncluded", "Both days are included.")}
            </p>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
