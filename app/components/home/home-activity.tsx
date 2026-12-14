/**
 * "Activity" (design ai/FE/home-console-rail-design.md §4.2): one card with
 * the window's run columns over one lane per workflow, each run a bar from its
 * start to its end (or now). The window lives in `?window=`, so the segments
 * are links and switching is a loader round trip.
 */
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigation, useSearchParams } from "react-router";

import {
  activityColumns,
  buildRunLanes,
  columnPlacement,
  CONSOLE_WINDOWS,
  LANE_RUN_PAGE,
  parseConsoleWindow,
  type ConsoleWindow,
  type HomeConsoleData,
  type LaneBarTone,
} from "~/components/home/home-console-core";
import { editedHref, type HomeWorkflowCard } from "~/components/home/home-core";
import { WorkflowGlyph } from "~/components/home/home-edited-list";
import { CONSOLE_CARD_CLASS, CONSOLE_HEADING_CLASS } from "~/components/home/home-console-styles";
import { formatRunTimestamp } from "~/components/workflow/workflow-overview-logic";
import { Card } from "~/components/ui/molecules/card";
import { useTimeZone } from "~/hooks/use-time-zone";
import { runHref, runsHref } from "~/lib/chat-routes";
import { tr } from "~/lib/tr";
import { runStatusChip } from "~/lib/workflow-view";
import { cn } from "~/utils/cn";

export type HomeActivityProps = {
  data: HomeConsoleData;
  /** The workflow list, for each lane's own icon. */
  workflows: readonly HomeWorkflowCard[];
  now: number;
  /** `Date#getTimezoneOffset` sign; places the axis ticks on local hour and day boundaries. */
  tzOffsetMinutes: number | null;
};

const LABEL_COL_PX = 200;
/** Room right of the track so the "Now" label at 100% is not clipped. */
const TRACK_END_PX = 20;
const GRAPH_HEIGHT_PX = 96;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

const DAY_MS = 24 * HOUR_MS;

/** The presets land on 15m, 1h, 4h and 1d; a last-visit window of any span picks the nearest. */
function tickStepMs(spanMs: number): number {
  if (spanMs <= 1.5 * HOUR_MS) return 15 * MINUTE_MS;
  if (spanMs <= 8 * HOUR_MS) return HOUR_MS;
  if (spanMs <= 36 * HOUR_MS) return 4 * HOUR_MS;
  return DAY_MS;
}

/**
 * One tone language for bars, columns and the legend. Each accent is mixed
 * into --bg-primary for the fill and into --text-primary for the ink, so both
 * flip with the theme: a light tint with dark ink on light, a dark tint with
 * light ink on dark. The fixed *-tint tokens read as mud or vanish on dark.
 */
function tone(accent: string): { fill: string; ink: string; edge: string } {
  return {
    fill: `color-mix(in srgb, ${accent} 14%, var(--bg-primary))`,
    ink: `color-mix(in srgb, ${accent} 65%, var(--text-primary))`,
    edge: `color-mix(in srgb, ${accent} 55%, transparent)`,
  };
}

const TONES: Record<LaneBarTone, { fill: string; ink: string; edge: string }> = {
  done: { fill: "var(--bg-elevated)", ink: "var(--text-secondary)", edge: "var(--border-default)" },
  running: tone("var(--accent-blue)"),
  waiting: tone("var(--accent-orange)"),
  failed: tone("var(--accent-red)"),
};

/** Fill, ink and the inset hairline; `ring` adds the 1px page-coloured gap that separates touching bars. */
function toneStyle(t: LaneBarTone, ring = false): CSSProperties {
  const { fill, ink, edge } = TONES[t];
  const inset = `inset 0 0 0 0.5px ${edge}`;
  return {
    background: fill,
    color: ink,
    boxShadow: ring ? `0 0 0 1px var(--bg-primary), ${inset}` : inset,
  };
}

/** Overlapping bars paint the one that needs the viewer on top. */
const TONE_LAYER: Record<LaneBarTone, string> = {
  waiting: "z-[4]",
  failed: "z-[3]",
  running: "z-[2]",
  done: "z-[1]",
};

/**
 * The width a bar needs before its label shows whole (label plus its 7px
 * sides, with room for zh-TW and the Geist font); narrower bars stay unlabelled.
 */
const LABEL_FITS: Partial<Record<LaneBarTone, string>> = {
  waiting: "@min-[76px]:inline",
  failed: "@min-[52px]:inline",
};

/** Stack order bottom to top, matching the audit overview's fold. */
const COLUMN_BANDS = [
  { key: "succeeded", tone: "done" },
  { key: "running", tone: "running" },
  { key: "waiting", tone: "waiting" },
  { key: "failed", tone: "failed" },
] as const;

/** Legend order: calm to urgent, as the columns stack. */
const LEGEND: readonly LaneBarTone[] = ["done", "running", "waiting", "failed"];

function toneText(t: LaneBarTone): string {
  switch (t) {
    case "done":
      return tr("home.console.activity.legendDone", "Done");
    case "running":
      return tr("home.console.activity.legendRunning", "Running");
    case "waiting":
      return tr("home.console.activity.barWaiting", "Needs you");
    case "failed":
      return tr("home.console.activity.barFailed", "Failed");
  }
}

/** Local step boundaries inside the window, dropping any that would crowd the "Now" label. */
function axisTicks(
  fromMs: number,
  toMs: number,
  tzOffsetMinutes: number | null,
  timeZone: string,
  language: string,
): { ms: number; pct: number; label: string }[] {
  const span = Math.max(1, toMs - fromMs);
  const step = tickStepMs(span);
  // localDayStart's fold, generalised to any step that divides a day.
  const offsetMs = (tzOffsetMinutes ?? 0) * MINUTE_MS;
  const first = Math.floor((fromMs - offsetMs) / step) * step + offsetMs;
  // The i18n language, not the browser's, so the server and client agree.
  const format = new Intl.DateTimeFormat(
    language,
    step === DAY_MS ? { weekday: "short", timeZone } : { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone },
  );
  const ticks = [];
  for (let ms = first; ms <= toMs; ms += step) {
    const pct = ((ms - fromMs) / span) * 100;
    if (pct > 0 && pct < 92) ticks.push({ ms, pct, label: format.format(ms) });
  }
  return ticks;
}

export function HomeActivity({ data, workflows, now, tzOffsetMinutes }: HomeActivityProps) {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  // A window switch reruns the whole loader; mark where it is going meanwhile.
  const navigation = useNavigation();
  const pending =
    navigation.location?.pathname === location.pathname
      ? parseConsoleWindow(new URLSearchParams(navigation.location.search).get("window"), data.lastVisitMs)
      : null;
  const switchingTo = pending != null && pending !== data.window ? pending : null;

  const windowHref = (w: ConsoleWindow) => {
    const next = new URLSearchParams(searchParams);
    next.set("window", w);
    return `${location.pathname}?${next.toString()}`;
  };

  return (
    <section
      aria-labelledby="home-activity-heading"
      aria-busy={switchingTo != null || undefined}
      className="flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="home-activity-heading" className={CONSOLE_HEADING_CLASS}>
          {tr("home.console.activity.heading", "Activity")}
        </h2>
        <nav
          aria-label={tr("home.console.activity.window", "Time window")}
          className="inline-flex gap-0.5 rounded-[9px] bg-[var(--bg-tertiary)] p-0.5"
        >
          {(data.lastVisitMs != null ? (["last", ...CONSOLE_WINDOWS] as const) : CONSOLE_WINDOWS).map((w) => {
            const active = w === data.window;
            return (
              <Link
                key={w}
                to={windowHref(w)}
                preventScrollReset
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-6 items-center rounded-[7px] px-[9px] text-small transition-[color,opacity] duration-base ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                  active
                    ? "bg-[var(--bg-primary)] font-medium text-[var(--text-primary)] shadow-control-thumb"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  active && switchingTo != null && "opacity-50",
                  w === switchingTo && "font-medium text-[var(--text-primary)]",
                )}
              >
                {w === "last" ? tr("home.console.activity.windowLast", "Since last visit") : w}
              </Link>
            );
          })}
        </nav>
      </div>
      <div className={cn("transition-opacity duration-base ease-out", switchingTo != null && "opacity-60")}>
        <ActivityBody
          data={data}
          workflows={workflows}
          now={now}
          tzOffsetMinutes={tzOffsetMinutes}
          retryHref={`${location.pathname}${location.search}`}
        />
      </div>
    </section>
  );
}

function ActivityBody({ data, workflows, now, tzOffsetMinutes, retryHref }: HomeActivityProps & { retryHref: string }) {
  const timeZone = useTimeZone();
  const { i18n } = useTranslation("common");
  const language = i18n.resolvedLanguage ?? i18n.language ?? "en";

  if (data.series == null || data.runs == null) {
    return (
      <Card padding="none" elevation={0} className={cn(CONSOLE_CARD_CLASS, "flex h-[120px] flex-col items-center justify-center gap-1")}>
        <span className="text-body text-[var(--text-secondary)]">
          {tr("home.console.activity.unavailable", "Activity is unavailable right now.")}
        </span>
        <Link to={retryHref} className="text-small font-medium text-[var(--text-primary)] hover:underline">
          {tr("home.console.activity.retry", "Try again")}
        </Link>
      </Card>
    );
  }

  const columns = activityColumns(data.series);
  const total = columns.reduce((n, c) => n + c.total, 0);
  const range = { fromMs: data.fromMs, toMs: data.toMs };
  const { bucketMs } = data.series;
  const { lanes, hiddenLaneCount } = buildRunLanes(data.runs.items, range, now);

  if (total === 0 && lanes.length === 0) {
    return (
      <Card padding="none" elevation={0} className={cn(CONSOLE_CARD_CLASS, "relative flex h-[200px] items-center justify-center overflow-hidden")}>
        <div
          aria-hidden
          className="absolute"
          style={{
            inset: `24px 24px 24px ${LABEL_COL_PX}px`,
            background: "repeating-linear-gradient(90deg, var(--border-subtle) 0 1px, transparent 1px 16.66%)",
          }}
        />
        <div className="relative flex flex-col items-center gap-1 rounded-[12px] bg-[var(--bg-primary)] px-5 py-3.5 text-center">
          <span className="text-body font-medium text-[var(--text-primary)]">
            {data.window === "last"
              ? tr("home.console.activity.emptyTitleLast", "No runs since your last visit")
              : tr("home.console.activity.emptyTitle", "No runs in the last {{window}}", { window: data.window })}
          </span>
          <span className="text-small text-[var(--text-muted)]">
            {tr("home.console.activity.emptyBody", "Workflow runs show up here as they start.")}
          </span>
        </div>
      </Card>
    );
  }

  const max = columns.reduce((n, c) => Math.max(n, c.total), 0);
  // The tallest stack's bands plus their three 1px gaps fill the graph exactly.
  const bandScale = (GRAPH_HEIGHT_PX - (COLUMN_BANDS.length - 1)) / Math.max(1, max);
  const span = Math.max(1, data.toMs - data.fromMs);
  const nowPct = Math.min(100, Math.max(0, ((now - data.fromMs) / span) * 100));
  const ticks = axisTicks(data.fromMs, data.toMs, tzOffsetMinutes, timeZone, language);
  const runsById = new Map(data.runs.items.map((r) => [r.id, r]));
  const iconByWorkflowId = new Map(workflows.map((w) => [w.id, w.iconName]));
  const truncated = data.runs.truncated;
  const untitled = tr("home.console.activity.untitled", "Untitled workflow");
  const grid = { gridTemplateColumns: `${LABEL_COL_PX}px minmax(0, 1fr)` };
  const track = { marginRight: TRACK_END_PX };

  return (
    <Card padding="none" elevation={0} className={cn(CONSOLE_CARD_CLASS, "overflow-hidden pt-[18px]")}>
      <div className="grid" style={grid}>
        <div className="flex flex-col px-4">
          <span className="text-[20px] font-semibold leading-tight tabular-nums text-[var(--text-primary)]">{total.toLocaleString("en-US")}</span>
          <span className="text-small text-[var(--text-muted)]">{tr("home.console.activity.runs", "Runs")}</span>
          <ul className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1">
            {LEGEND.map((t) => (
              <li key={t} className="flex min-w-0 items-center gap-1.5 text-[11px] leading-4 text-[var(--text-muted)]">
                <span aria-hidden className="size-2 shrink-0 rounded-[2px]" style={toneStyle(t)} />
                <span className="truncate">{toneText(t)}</span>
              </li>
            ))}
          </ul>
        </div>
        {/* The lanes' time scale: each column sits over the span its bucket covers. */}
        <div className="relative" style={{ ...track, height: GRAPH_HEIGHT_PX }} aria-hidden>
          {columns.map((c) => {
            const place = columnPlacement(c.startMs, bucketMs, range);
            if (place == null) return null;
            return (
              <div
                key={c.startMs}
                className="absolute bottom-0 flex h-full flex-col-reverse gap-px"
                style={{ left: `${place.leftPct}%`, width: `calc(${place.widthPct}% - 2px)` }}
              >
                {COLUMN_BANDS.filter((b) => c[b.key] > 0).map((b) => (
                  <div
                    key={b.key}
                    className="shrink-0 rounded-[2px]"
                    style={{ height: Math.max(2, c[b.key] * bandScale), ...toneStyle(b.tone) }}
                  />
                ))}
              </div>
            );
          })}
          <div className="absolute inset-y-0 w-px bg-[var(--accent-blue)]" style={{ left: `${nowPct}%` }} />
        </div>
      </div>

      <div className="mt-2.5 grid border-b border-solid border-[var(--border-subtle)] pb-1.5" style={grid} aria-hidden>
        <div />
        <div className="relative h-4" style={track}>
          {ticks.map((t) => (
            <span key={t.ms} className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-[11px] leading-4 tabular-nums text-[var(--text-muted)]" style={{ left: `${t.pct}%` }}>
              {t.label}
            </span>
          ))}
          <span
            className="absolute top-0 -translate-x-1/2 whitespace-nowrap bg-[var(--bg-primary)] px-1 text-[11px] font-semibold leading-4 text-[var(--accent-blue)]"
            style={{ left: `${nowPct}%` }}
          >
            {tr("home.console.activity.now", "Now")}
          </span>
        </div>
      </div>

      <div className="relative py-1.5">
        {/* Divides the workflow names from the timeline. */}
        <div aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-[var(--border-default)]" style={{ left: LABEL_COL_PX - 1 }} />
        <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: LABEL_COL_PX, right: TRACK_END_PX }}>
          {ticks.map((t) => (
            <div key={t.ms} className="absolute inset-y-0 w-px bg-[var(--border-subtle)]" style={{ left: `${t.pct}%` }} />
          ))}
          <div className="absolute inset-y-0 w-px bg-[var(--accent-blue)] opacity-50" style={{ left: `${nowPct}%` }} />
        </div>
        <ul>
          {lanes.map((lane) => {
            const name = lane.name || untitled;
            return (
              <li key={lane.workflowId} className="relative grid h-9" style={grid}>
                <Link
                  to={editedHref({ kind: "workflow", id: lane.workflowId })}
                  className="flex min-w-0 items-center gap-2 pl-4 pr-3 text-small font-medium text-[var(--text-primary)] hover:underline"
                >
                  <WorkflowGlyph iconName={iconByWorkflowId.get(lane.workflowId)} className="size-5 rounded-[5px]" />
                  <span className="truncate">{name}</span>
                </Link>
                <div className="relative" style={track}>
                  {lane.bars.map((bar) => {
                    const run = runsById.get(bar.runId);
                    const startMs = run ? (run.startedAt ?? run.createdAt) : null;
                    const label = tr("home.console.activity.barLabel", "{{workflow}}, {{status}}, started {{time}}", {
                      workflow: name,
                      status: run ? runStatusChip(run.status).label : "",
                      time: startMs != null ? formatRunTimestamp(now, startMs, timeZone) : "",
                    });
                    return (
                      <Link
                        key={bar.runId}
                        to={runHref(bar.runId)}
                        aria-label={label}
                        className={cn(
                          "@container absolute top-[9px] flex h-[18px] min-w-[5px] items-center overflow-hidden whitespace-nowrap rounded-[5px] text-[11px] font-medium transition-[filter] duration-fast ease-out hover:brightness-95 focus-visible:z-10 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                          TONE_LAYER[bar.tone],
                        )}
                        style={{ left: `${bar.leftPct}%`, width: `${bar.widthPct}%`, ...toneStyle(bar.tone, true) }}
                      >
                        {/* Whole or not at all: a label shows only once its bar is wide enough to hold it. */}
                        {bar.labelled ? (
                          <span className={cn("hidden px-[7px]", LABEL_FITS[bar.tone])}>{toneText(bar.tone)}</span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {truncated || hiddenLaneCount > 0 ? (
        <div className="flex h-11 items-center justify-between gap-3 border-t border-solid border-[var(--border-subtle)] px-4 text-small">
          <span className="text-[var(--text-muted)]">
            {truncated ? tr("home.console.activity.truncated", "Showing the latest {{count}} runs", { count: LANE_RUN_PAGE }) : null}
          </span>
          {hiddenLaneCount > 0 ? (
            <Link to={runsHref()} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
              {tr("home.console.activity.moreLanes", "+{{count}} more in Runs", { count: hiddenLaneCount })}
            </Link>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
