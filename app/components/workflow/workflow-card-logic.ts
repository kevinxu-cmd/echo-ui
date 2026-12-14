/**
 * Pure label helpers for the Workflow Library card and list. Kept React-free
 * (icons are passed through as components, never rendered here) so vitest
 * covers them directly, per the frontend convention.
 */
import { Bell, Clock, Code2, type LucideIcon, Play, Upload, Webhook, Zap } from "lucide-react";

import { clockTime12h, weekdayShort } from "~/components/workflow/workflow-overview-logic";
import type { WorkflowActivityStatus } from "~/lib/priority-types";
import { tr } from "~/lib/tr";

/** Body text when a workflow has no description. Descriptions were only made
 *  capturable in the editor recently, so most existing workflows hit this. */
export function workflowCardNoDescription(): string {
  return tr("workflow.card.noDescription", "No description");
}

/** Card copy when a workflow has no configured trigger. */
export function triggerManualLabel(): string {
  return tr("workflow.manual", "Manual");
}

/** Backend trigger spelling → card copy. "cron" reads as "Schedule" because
 *  that is what the editor's trigger picker calls it. */
function triggerLabels(): Record<string, string> {
  return {
    webhook: tr("workflow.webhook", "Webhook"),
    cron: tr("workflow.schedule", "Schedule"),
    event: tr("workflow.event", "Event"),
    file_upload: tr("workflow.fileUpload", "File upload"),
    api: tr("workflow.card.endpoint", "Endpoint"),
    manual: triggerManualLabel(),
  };
}

/** Unknown kinds fall through to the raw slug: a trigger type added to the
 *  backend must render as something rather than blank out the chip. */
export function triggerLabel(kind: string): string {
  return triggerLabels()[kind] ?? kind;
}

/** Expand a cron day-of-week field into a day set. Supports single values,
 *  comma lists, and RANGES (`1-5`) - ranges are what the seeded workflows
 *  actually use, and the canvas's own `parseCronExpression` rejects them. */
function parseWeekdayField(field: string): number[] | null {
  const days = new Set<number>();
  for (const part of field.split(",")) {
    const range = /^(\d)-(\d)$/.exec(part);
    if (range) {
      const [from, to] = [Number(range[1]), Number(range[2])];
      if (from > to || to > 6) return null;
      for (let d = from; d <= to; d += 1) days.add(d);
      continue;
    }
    if (!/^\d$/.test(part)) return null;
    days.add(Number(part));
  }
  return days.size > 0 ? [...days].sort((a, b) => a - b) : null;
}

/**
 * Compact cadence for a cron expression: "Weekdays 7:00 AM", "Hourly",
 * "Daily 9:00 AM", "Mon, Wed 8:00 AM", "Day 3 9:00 AM". Null when the shape is
 * not one a person would want spelled out, so the caller can fall back to a
 * plain "Schedule" rather than leak a raw cron string into the UI.
 *
 * Deliberately not `parseCronExpression` from canvas-serialize: that one is the
 * inverse of the canvas's own writer and rejects both the range syntax and the
 * wildcard hour that real seeded workflows use.
 */
export function scheduleLabel(expression: string | null | undefined): string | null {
  if (!expression) return null;
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [minuteRaw, hourRaw, domRaw, monthRaw, dowRaw] = parts;
  if (monthRaw !== "*") return null;
  if (!/^\d{1,2}$/.test(minuteRaw)) return null;
  const minute = Number(minuteRaw);
  if (minute > 59) return null;

  // Wildcard hour with a fixed minute is the "every hour" shape.
  if (hourRaw === "*") {
    return domRaw === "*" && dowRaw === "*" ? tr("workflow.card.hourly", "Hourly") : null;
  }
  if (!/^\d{1,2}$/.test(hourRaw)) return null;
  const hour = Number(hourRaw);
  if (hour > 23) return null;
  const time = clockTime12h(hour, minute);

  if (domRaw !== "*") {
    if (!/^\d{1,2}$/.test(domRaw) || dowRaw !== "*") return null;
    const dom = Number(domRaw);
    if (dom < 1 || dom > 31) return null;
    return tr("workflow.card.dayOfMonthAt", "Day {{day}} {{time}}", { day: dom, time });
  }
  const daily = () => tr("workflow.card.dailyAt", "Daily {{time}}", { time });
  if (dowRaw === "*") return daily();

  const days = parseWeekdayField(dowRaw);
  if (days == null) return null;
  if (days.length === 7) return daily();
  if (days.length === 5 && days.every((d, i) => d === i + 1)) {
    return tr("workflow.card.weekdaysAt", "Weekdays {{time}}", { time });
  }
  return tr("workflow.card.daysAt", "{{days}} {{time}}", {
    days: days.map(weekdayShort).join(", "),
    time,
  });
}

/** "4 nodes" / "1 node" - the card's structural fact, rendered as a pill. */
export function nodeCountLabel(count: number): string {
  return tr("workflow.card.nodeCount", {
    count,
    formatted: count.toLocaleString("en-US"),
    defaultValue: count === 1 ? "{{formatted}} node" : "{{formatted}} nodes",
  });
}

/** Glyph per trigger kind. An icon alone is ambiguous at 11px (a clock could
 *  read as "last run"), so it always ships beside the text label. */
const TRIGGER_ICONS: Record<string, LucideIcon> = {
  webhook: Webhook,
  cron: Clock,
  event: Bell,
  file_upload: Upload,
  api: Code2,
  manual: Play,
};

export function triggerIcon(kind: string): LucideIcon {
  return TRIGGER_ICONS[kind] ?? Zap;
}

export type TriggerSummary = {
  label: string;
  Icon: LucideIcon;
  /** Kinds beyond the first, rendered as a "+N". */
  extraCount: number;
};

/**
 * How a workflow runs, as one label + glyph. A schedule resolves to its real
 * cadence ("Weekdays 7:00 AM") because that is the fact worth the space -
 * "Schedule" is only the fallback for a cron shape we cannot read.
 */
export function triggerSummary(
  kinds: string[],
  cronExpression: string | null | undefined,
): TriggerSummary {
  const extraCount = Math.max(0, kinds.length - 1);
  const primary = kinds[0];
  if (primary == null) {
    return { label: triggerManualLabel(), Icon: Play, extraCount };
  }
  const Icon = TRIGGER_ICONS[primary] ?? Zap;
  if (primary === "cron") {
    return { label: scheduleLabel(cronExpression) ?? triggerLabel(primary), Icon, extraCount };
  }
  return { label: triggerLabel(primary), Icon, extraCount };
}

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const MONTH_MS = 30 * DAY_MS;
const YEAR_MS = 365 * DAY_MS;

/** "5m" / "3h" / "6d" / "2mo" / "1y" - the tray is too narrow for prose.
 *  Clamped at zero so a clock-skewed future timestamp reads "now", never "-3m". */
export function compactAge(ts: number): string {
  const elapsed = Math.max(0, Date.now() - ts);
  if (elapsed < MINUTE_MS) return tr("workflow.age.now", "now");
  if (elapsed < HOUR_MS) {
    return tr("workflow.age.minutes", "{{n}}m", { n: Math.floor(elapsed / MINUTE_MS) });
  }
  if (elapsed < DAY_MS) return tr("workflow.age.hours", "{{n}}h", { n: Math.floor(elapsed / HOUR_MS) });
  if (elapsed < MONTH_MS) return tr("workflow.age.days", "{{n}}d", { n: Math.floor(elapsed / DAY_MS) });
  if (elapsed < YEAR_MS) {
    return tr("workflow.age.months", "{{n}}mo", { n: Math.floor(elapsed / MONTH_MS) });
  }
  return tr("workflow.age.years", "{{n}}y", { n: Math.floor(elapsed / YEAR_MS) });
}

/**
 * How much a workflow has run: "1 run", "1,204 runs", or nothing at all.
 *
 * Null rather than "0 runs" at zero, because a zero read as a count is an
 * accusation - and every caller pairs this with a recency fact that already
 * delivers the same news without the sting. Thousands are grouped, in a pinned
 * `en-US` like every other grouped number in the app: the label renders on the
 * server and again in the browser, and an unpinned locale would let the two
 * disagree across the hydration boundary.
 *
 * Shared with the Home page's workflow cards, which report the same fact in the
 * same words - one spelling, so the two surfaces cannot drift apart.
 */
export function runCountLabel(runCount: number): string | null {
  if (runCount <= 0) return null;
  return tr("workflow.card.runCount", {
    count: runCount,
    formatted: runCount.toLocaleString("en-US"),
    defaultValue: runCount === 1 ? "{{formatted}} run" : "{{formatted}} runs",
  });
}

/**
 * Tray activity: "Ran 3d · 12 runs" / "Never run". Recency lives in the tray
 * rather than the meta row so the meta row can carry identity (trigger, size,
 * connectors) while the tray carries provenance and liveness.
 */
export function activityLabel(lastRunAt: number | null, runCount: number): string {
  if (lastRunAt == null) return tr("workflow.card.neverRun", "Never run");
  const ran = tr("workflow.card.ranAgo", "Ran {{age}}", { age: compactAge(lastRunAt) });
  const runs = runCountLabel(runCount);
  return runs ? `${ran} · ${runs}` : ran;
}

/**
 * A workflow's live status, from the Priority store's map. Missing entries
 * default to idle - the window before the first poll lands, and any workflow
 * that has never run - so the column never flickers or shows a spinner on
 * load.
 */
export function workflowStatusFor(
  workflowId: string,
  statuses: Readonly<Record<string, WorkflowActivityStatus>>,
): WorkflowActivityStatus {
  return statuses[workflowId] ?? "idle";
}
