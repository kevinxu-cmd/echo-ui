/**
 * The Home rail (design ai/FE/home-console-rail-design.md §5): who am I
 * (Workspace), how today is going (Today), what can I start (Quick actions,
 * build mode only) and what runs without me (Automations).
 */
import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router";

import {
  automationRows,
  todayMetrics,
  workspaceSummary,
  type HomeConsoleData,
  type TodayDelta,
  type TodayMetric,
  type TodayMetricKey,
} from "~/components/home/home-console-core";
import { CONSOLE_CARD_CLASS, CONSOLE_HEADING_CLASS } from "~/components/home/home-console-styles";
import { editedHref, type HomeWorkflowCard, type OnboardingStepKey } from "~/components/home/home-core";
import { WorkflowGlyph } from "~/components/home/home-edited-list";
import { SetupStepPreview, stepCopy, stepHref } from "~/components/home/home-header";
import { Card } from "~/components/ui/molecules/card";
import { ConnectorMarks } from "~/components/ui/molecules/connector-marks";
import { DeltaPill } from "~/components/ui/molecules/delta-pill";
import { tr } from "~/lib/tr";
import { cn } from "~/utils/cn";

export type HomeRailProps = {
  data: HomeConsoleData;
  workflows: HomeWorkflowCard[];
  now: number;
  /** `Date#getTimezoneOffset` sign; null folds Today on UTC midnight. */
  tzOffsetMinutes: number | null;
  /** Build mode only: while onboarding, the setup cards already offer these. */
  showQuickActions: boolean;
  firstReadyAgentId: string | null;
};

const LINK_CLASS = "text-small text-[var(--text-secondary)] hover:text-[var(--text-primary)]";

// ─────────────────────────────────────────────────────────────────────────────
// Workspace (§5.1)
// ─────────────────────────────────────────────────────────────────────────────

function Workspace({ data }: { data: HomeConsoleData }) {
  const { orgName, connected, total, providers } = workspaceSummary(data.orgName || null, data.connections);
  // An empty list reads like a broken one ("0 of 0"), so it hides with a failed one.
  const hasApps = total != null && total > 0;
  if (orgName == null && !hasApps) return null;
  // No org avatar field exists, so the tile carries the name's first letter.
  const initial = orgName ? Array.from(orgName.trim())[0]?.toUpperCase() : null;
  return (
    <div className="flex items-center gap-3">
      {initial ? (
        <span
          aria-hidden
          className="flex size-[45px] shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-inverse)] text-paragraph font-semibold text-[var(--text-inverse)]"
        >
          {initial}
        </span>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        {orgName ? <span className="truncate text-[15px] font-semibold text-[var(--text-primary)]">{orgName}</span> : null}
        {hasApps ? (
          <span className="text-small text-[var(--text-muted)]">
            {tr("home.console.workspace.apps", "{{connected}} of {{total}} apps connected", { connected, total })}
            {" · "}
            <Link to="/connections" className="text-[var(--text-primary)] hover:underline">
              {tr("home.console.workspace.connect", "Connect")}
            </Link>
          </span>
        ) : null}
        {providers.length > 0 ? <ConnectorMarks providers={providers} max={5} className="mt-1.5" /> : null}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Today (§5.2)
// ─────────────────────────────────────────────────────────────────────────────

function metricLabel(key: TodayMetricKey): string {
  switch (key) {
    case "runs":
      return tr("home.console.today.runs", "Runs");
    case "succeeded":
      return tr("home.console.today.succeeded", "Succeeded");
    case "failed":
      return tr("home.console.today.failed", "Failed");
    case "waiting":
      return tr("home.console.today.waiting", "Waiting");
  }
}

/** "+3" / "-2" for counts, "+10 pts" / "-4 pts" for the success rate. */
function deltaLabel({ direction, value, unit }: TodayDelta): string {
  const sign = direction === "up" ? "+" : direction === "down" ? "-" : "";
  return unit === "points"
    ? tr("home.console.today.deltaPoints", "{{sign}}{{value}} pts", { sign, value })
    : tr("home.console.today.deltaCount", "{{sign}}{{value}}", { sign, value });
}

const SPARK_W = 64;
const SPARK_H = 20;
/** Keeps the 1.5px stroke and its round caps inside the box; the x scale can shrink with the cell. */
const SPARK_PAD_X = 2;
/** The y scale never shrinks, so this holds the peak and its cap clear of the top edge. */
const SPARK_PAD_Y = 4;

/** A week of days as polyline points; an all-zero week lies flat on the floor. */
function sparkPoints(values: readonly number[]): string {
  const max = Math.max(0, ...values);
  const step = (SPARK_W - 2 * SPARK_PAD_X) / Math.max(1, values.length - 1);
  return values
    .map((v, i) => {
      const y = SPARK_H - SPARK_PAD_Y - (max === 0 ? 0 : (v / max) * (SPARK_H - 2 * SPARK_PAD_Y));
      return `${SPARK_PAD_X + i * step},${y}`;
    })
    .join(" ");
}

/**
 * No comparison (nothing finished on one side, or no matching span) reads as a
 * flat 0, so all four tiles keep the same anatomy.
 */
function shownDelta(metric: TodayMetric): TodayDelta {
  return (
    metric.delta ?? {
      direction: "flat",
      tone: "neutral",
      value: 0,
      unit: metric.key === "succeeded" ? "points" : "count",
    }
  );
}

function Metric({ metric, index }: { metric: TodayMetric; index: number }) {
  const delta = shownDelta(metric);
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 px-4 pb-3 pt-3.5",
        index % 2 === 0 && "border-r border-solid border-[var(--border-subtle)]",
        index < 2 && "border-b border-solid border-[var(--border-subtle)]",
      )}
    >
      <span className="text-small text-[var(--text-muted)]">{metricLabel(metric.key)}</span>
      <span className="text-[22px] font-semibold leading-[1.2] tracking-heading tabular-nums text-[var(--text-primary)]">
        {metric.value}
      </span>
      <div className="mt-1 flex items-center justify-between gap-2">
        <DeltaPill label={deltaLabel(delta)} direction={delta.direction} tone={delta.tone} />
        {/* Gives way to the pill: at the narrowest rail, or in a longer locale, the line narrows instead of the cell overflowing. */}
        <svg
          viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
          height={SPARK_H}
          preserveAspectRatio="none"
          aria-hidden
          className="ml-auto min-w-0 max-w-[64px] flex-1 text-[var(--text-disabled)]"
        >
          <polyline
            points={sparkPoints(metric.spark)}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}

function Today({ data, now, tzOffsetMinutes }: Pick<HomeRailProps, "data" | "now" | "tzOffsetMinutes">) {
  const metrics = todayMetrics(data.todaySeries, now, tzOffsetMinutes);
  return (
    <section aria-labelledby="home-rail-today-heading" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="home-rail-today-heading" className={CONSOLE_HEADING_CLASS}>
          {tr("home.console.today.heading", "Today")}
        </h2>
        {metrics ? (
          <span className="text-small text-[var(--text-muted)]">
            {tr("home.console.today.vsYesterday", "vs yesterday")}
          </span>
        ) : null}
      </div>
      {metrics ? (
        <Card padding="none" elevation={0} className={cn(CONSOLE_CARD_CLASS, "grid grid-cols-2")}>
          {metrics.map((metric, index) => (
            <Metric key={metric.key} metric={metric} index={index} />
          ))}
        </Card>
      ) : (
        // A failed fetch must never read as a quiet day.
        <Card padding="none" elevation={0} className={cn(CONSOLE_CARD_CLASS, "flex h-[120px] items-center justify-center")}>
          <span className="text-small text-[var(--text-muted)]">
            {tr("home.console.today.unavailable", "Unavailable")}
          </span>
        </Card>
      )}
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Quick actions (§5.3)
// ─────────────────────────────────────────────────────────────────────────────

const QUICK_ACTIONS: readonly OnboardingStepKey[] = ["run-task", "add-knowledge", "create-agent", "build-workflow"];

function QuickActions({ firstReadyAgentId }: { firstReadyAgentId: string | null }) {
  return (
    <section aria-labelledby="home-rail-quick-heading" className="flex flex-col gap-3">
      <h2 id="home-rail-quick-heading" className={CONSOLE_HEADING_CLASS}>
        {tr("home.console.quickActions.heading", "Quick actions")}
      </h2>
      <ul className="flex flex-col gap-2">
        {QUICK_ACTIONS.map((key) => {
          const { title, description } = stepCopy(key);
          return (
            <li
              key={key}
              className="group relative flex min-w-0 items-center gap-3 rounded-[14px] border-[0.5px] border-solid border-[var(--border-default)] bg-[var(--bg-primary)] py-1.5 pl-1.5 pr-3 shadow-control transition-[box-shadow,transform] duration-base ease-out hover:shadow-elevation-1 active:scale-[0.98] has-[:focus-visible]:shadow-[var(--shadow-focus)]"
            >
              {/* An overlay, not a wrapper: the preview holds real cards whose controls cannot sit in a link. */}
              <Link
                to={stepHref(key, firstReadyAgentId)}
                aria-label={`${title}. ${description}`}
                className="absolute inset-0 z-0 rounded-[inherit] focus-visible:outline-none"
              />
              <SetupStepPreview step={key} className="pointer-events-none w-[104px] rounded-[9px] border-[0.5px]" />
              <span className="pointer-events-none flex min-w-0 flex-col gap-px">
                <span className="truncate text-body font-medium text-[var(--text-primary)]">{title}</span>
                <span className="truncate text-small text-[var(--text-muted)]">{description}</span>
              </span>
              <ArrowUpRight
                aria-hidden
                className="pointer-events-none ml-auto size-[15px] shrink-0 text-[var(--text-muted)] transition-[color,transform] duration-base ease-out group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-[var(--text-primary)]"
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Automations (§5.4)
// ─────────────────────────────────────────────────────────────────────────────

function Automations({ workflows, unavailable }: { workflows: HomeWorkflowCard[]; unavailable: boolean }) {
  const { rows, total } = automationRows(unavailable ? [] : workflows);
  return (
    <section aria-labelledby="home-rail-automations-heading" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="home-rail-automations-heading" className={CONSOLE_HEADING_CLASS}>
          {tr("home.console.automations.heading", "Automations")}
          {total > 0 ? (
            <span className="text-small font-normal tabular-nums text-[var(--text-muted)]">{total}</span>
          ) : null}
        </h2>
        {total > rows.length ? (
          <Link to="/workflow" className={LINK_CLASS}>
            {tr("home.console.automations.viewAll", "View all")}
          </Link>
        ) : null}
      </div>
      {unavailable ? (
        // A failed list must never read as "nothing scheduled".
        <p className="flex h-[30px] items-center text-small text-[var(--text-muted)]">
          {tr("home.console.automations.unavailable", "Couldn't load automations.")}
        </p>
      ) : rows.length === 0 ? (
        <p className="flex h-[30px] items-center text-small text-[var(--text-muted)]">
          {tr("home.console.automations.empty", "No schedules or triggers yet")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {rows.map((row) => (
            <li key={row.workflowId}>
              <Link
                to={editedHref({ kind: "workflow", id: row.workflowId })}
                className="-mx-2 flex h-8 items-center gap-2.5 rounded-[8px] px-2 text-body text-[var(--text-primary)] transition-colors duration-base ease-out hover:bg-[var(--bg-hover)]"
              >
                <WorkflowGlyph iconName={row.iconName} className="size-5 rounded-[5px]" />
                <span className="truncate">
                  {row.name || tr("home.console.activity.untitled", "Untitled workflow")}
                </span>
                <span className="ml-auto shrink-0 whitespace-nowrap text-small tabular-nums text-[var(--text-muted)]">
                  {row.cadence}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export function HomeRail({ data, workflows, now, tzOffsetMinutes, showQuickActions, firstReadyAgentId }: HomeRailProps) {
  return (
    // Beside the main column it is one stack; wrapped under it, its sections
    // share the full width in a grid (the container is the console row's).
    <aside
      aria-label={tr("home.console.rail.label", "Workspace")}
      className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(300px,1fr))] items-start gap-7 @min-[1028px]:flex @min-[1028px]:flex-col @min-[1028px]:items-stretch"
    >
      <Workspace data={data} />
      <Today data={data} now={now} tzOffsetMinutes={tzOffsetMinutes} />
      {showQuickActions ? <QuickActions firstReadyAgentId={firstReadyAgentId} /> : null}
      <Automations workflows={workflows} unavailable={!data.workflowsLoaded} />
    </aside>
  );
}
