import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { ActivityChart } from "~/components/audit-logs/overview/activity-chart";
import {
  OVERVIEW_CARD,
  OVERVIEW_CARD_LINK,
} from "~/components/audit-logs/overview/card-chrome";
import { MixBar, type MixBarSegment } from "~/components/audit-logs/overview/mix-bar";
import {
  DistributionStrip,
  Gauge,
  MicroBars,
  MicroColumns,
} from "~/components/audit-logs/overview/micro-viz";
import {
  OverviewAlertLine,
  type AlertSection,
} from "~/components/audit-logs/overview/overview-alert-line";
import {
  OverviewEmptyEver,
  OverviewEmptyPeriod,
} from "~/components/audit-logs/overview/overview-empty";
import {
  OverviewRankedAgents,
  OverviewRankedWorkflows,
} from "~/components/audit-logs/overview/overview-ranked";
import { useRangeWording } from "~/components/audit-logs/use-range-wording";
import { ScrollFade } from "~/components/scroll-fade";
import { SectionHeader } from "~/components/ui/molecules/section-header";
import { StatTile } from "~/components/ui/molecules/stat-tile";
import type { LogStats } from "~/lib/audit-logs.server";
import type { PriorityItem } from "~/lib/priority-types";
import { validDurationMs } from "~/lib/workflow-view";
import type { OrgRunStats, RunSeries, RunSummary, WorkflowRunRollup } from "~/lib/workflows.mappers";
import type { OverviewTranslate } from "~/utils/audit-logs-format";
import {
  agentRankRows,
  chatMixRows,
  seriesColumns,
  failingRows,
  flaggedChatCount,
  flaggedChatRows,
  healthTiles,
  overviewDrill,
  overviewRunTotals,
  overviewState,
  periodIsComplete,
  runMixRows,
  presentAttention,
  waitingRows,
  workflowRankRows,
  type AttentionKind,
  type MixRow,
  type OverviewTile,
  type OverviewWindow,
  type TileViz,
} from "~/utils/audit-logs-overview";
import { resolveLogsRange } from "~/utils/audit-logs-range";
import { cn } from "~/utils/cn";

const PAGE_EDGE = "px-0";

const NO_WINDOW: OverviewWindow = {
  token: null,
  dateFrom: "",
  dateTo: "",
  fromMs: null,
  toMs: null,
  explicit: false,
};

function segments(rows: MixRow[]): MixBarSegment[] {
  return rows.map((row) => ({
    key: row.key,
    label: row.label,
    count: row.count,
    color: row.colorVar.startsWith("--") ? `var(${row.colorVar})` : row.colorVar,
    edge: row.edge,
    hatched: row.hatched,
    meta: row.meta ?? undefined,
    to: row.drill ?? undefined,
    alwaysShow: row.alwaysShow,
  }));
}

function TileSpark({ viz }: { viz: TileViz }) {
  if (viz.kind === "meter" || viz.kind === "scale")
    return <Gauge ratio={viz.ratio} color={viz.color} width={46} />;
  if (viz.kind === "distribution") return <DistributionStrip values={viz.values} width={72} />;
  if (viz.kind === "columns") return <MicroColumns columns={viz.columns} />;
  return <MicroBars segments={viz.segments} />;
}

const TILE_COLUMNS: Record<number, string> = {
  2: "xl:grid-cols-2",
  3: "xl:grid-cols-3",
  4: "xl:grid-cols-4",
  5: "xl:grid-cols-5",
};

function TileRow({ tiles, label }: { tiles: OverviewTile[]; label: string }) {
  if (tiles.length === 0) return null;

  return (
    <div
      className={cn(
        "grid shrink-0 grid-cols-2 gap-4",
        TILE_COLUMNS[tiles.length] ?? "xl:grid-cols-4",
      )}
      role="group"
      aria-label={label}
    >
      {tiles.map((tile) => (
        <Link
          key={tile.key}
          to={tile.drill}
          prefetch="intent"
          aria-label={`${tile.label} ${tile.value}`}
          className="min-w-0 rounded-[12px] no-underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <StatTile
            label={tile.label}
            qualifier={tile.qualifier}
            value={tile.value}
            valueColor={tile.valueColorVar}
            delta={tile.delta}
            spark={tile.viz ? <TileSpark viz={tile.viz} /> : undefined}
            sub={tile.sub ?? null}
            className={cn("h-full", OVERVIEW_CARD, OVERVIEW_CARD_LINK)}
          />
        </Link>
      ))}
    </div>
  );
}

function CardHead({
  label,
  linkLabel,
  linkHref,
}: {
  label: string;
  linkLabel: string;
  linkHref: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <span className="min-w-0 overflow-x-clip text-ellipsis whitespace-nowrap text-small font-medium text-[var(--text-muted)]">
        {label}
      </span>
      <span className="flex-1" aria-hidden />
      <Link
        to={linkHref}
        prefetch="intent"
        className="shrink-0 rounded-[6px] text-small font-medium text-[var(--text-secondary)] no-underline transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        {linkLabel} →
      </Link>
    </div>
  );
}

function Card({
  label,
  ariaLabel,
  title,
  linkLabel,
  linkHref,
  children,
}: {
  label: string;
  ariaLabel: string;
  title: string;
  linkLabel: string;
  linkHref: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={ariaLabel}
      className={cn("flex h-full min-w-0 flex-col gap-2 p-3", OVERVIEW_CARD)}
    >
      <CardHead label={label} linkLabel={linkLabel} linkHref={linkHref} />
      <p className="overflow-x-clip text-ellipsis whitespace-nowrap text-body font-medium text-[var(--text-primary)]">{title}</p>
      {children}
    </section>
  );
}

export type LogsOverviewProps = {
  window: OverviewWindow;
  now: number;
  timeZone: string;
  search: URLSearchParams;
  runStats: OrgRunStats | null;
  rollups: WorkflowRunRollup[] | null;
  attentionRollups: WorkflowRunRollup[] | null;
  periodControl: ReactNode;
  orgRuns: RunSummary[];
  runSeries: RunSeries | null;
  waitingRuns: RunSummary[];
  chatStats: LogStats | null;
  priorPeriod: {
    stats: OrgRunStats | null;
    rollups: WorkflowRunRollup[] | null;
    chatStats: LogStats | null;
  } | null;
  agentStats: { id: string; name: string; stats: LogStats | null }[];
  priorityItems: PriorityItem[];
  everActive: boolean | null;
};

/**
 * The Audit Logs Overview page: a line naming what needs attention now, then
 * the dashboard for the chosen period. The dashboard has stat tiles that
 * compare the period with the one before, cards of workflow runs by status and
 * chat rounds by state, and lists of the workflows that need attention and the
 * agents that drift most. A workspace with no activity yet, or a period with
 * none, gets an empty state instead.
 */
export function LogsOverview({
  window,
  now,
  timeZone,
  search,
  runStats,
  rollups,
  attentionRollups,
  periodControl,
  orgRuns,
  runSeries,
  waitingRuns,
  chatStats,
  priorPeriod,
  agentStats,
  priorityItems,
  everActive,
}: LogsOverviewProps) {
  const { t, i18n } = useTranslation("common");
  const period = useRangeWording(window, { timeZone, now });
  const overviewT: OverviewTranslate = (key, fallback, values) => t(key, fallback, values);
  const attentionWindow = resolveLogsRange(new URLSearchParams({ range: "24h" }), now);
  const flagged = flaggedChatRows(priorityItems, now, overviewT);
  const flaggedCount = flaggedChatCount(priorityItems);
  const waiting = waitingRows(waitingRuns, now, overviewT);
  const failing = failingRows(attentionRollups, attentionWindow, overviewT);
  const totals = overviewRunTotals(runStats, rollups);

  const state = overviewState({
    waitingCount: waiting.length,
    failingCount: failing.length,
    flaggedCount,
    runTotal: totals.total,
    chatTotal: chatStats?.totalChats ?? 0,
    everActive,
  });

  if (state === "empty-ever") {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col px-6 pb-6 pt-3">
        <OverviewEmptyEver />
      </div>
    );
  }

  if (state === "empty-period") {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 px-6 pb-6 pt-3">
        <SectionHeader
          title={t("logs.dashboardSection", "Dashboard")}
          trailing={periodControl}
          className={PAGE_EDGE}
        />
        <OverviewEmptyPeriod window={window} search={search} />
      </div>
    );
  }

  const href: Record<AttentionKind, string> = {
    waiting: overviewDrill("workflows", { status: "waiting" }, NO_WINDOW),
    failing: overviewDrill("workflows", {}, attentionWindow),
    flagged: overviewDrill("chats", { state: "severeDrift" }, attentionWindow),
  };

  const attentionSections: AlertSection[] = presentAttention([
    { kind: "waiting", rows: waiting },
    { kind: "failing", rows: failing },
    { kind: "flagged", rows: flagged },
  ]).map((section) => ({ ...section, viewAllHref: href[section.kind] }));

  const columns = seriesColumns(runSeries, timeZone, overviewT, i18n.resolvedLanguage ?? i18n.language);
  const complete = periodIsComplete(runStats, orgRuns.length);
  const durations = orgRuns.map(validDurationMs).filter((ms): ms is number => ms != null);

  const tiles = healthTiles({
    stats: runStats,
    rollups,
    chatStats,
    durations,
    complete,
    window,
    prior: priorPeriod ? { ...priorPeriod, label: period.comparison } : null,
    t: overviewT,
  });
  // The Runs tile charts the same days as the activity chart, when the period has them.
  const health = tiles.map((tile) =>
    tile.key === "runs" && columns.length > 0
      ? { ...tile, viz: { kind: "columns" as const, columns } }
      : tile,
  );

  const runSegments = segments(runMixRows(runStats, rollups, window, overviewT));
  const chatSegments = segments(chatMixRows(chatStats, flaggedCount, window, overviewT));

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ScrollFade className="flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-auto px-6 pb-6 pt-3">
        <section className="flex min-w-0 shrink-0 flex-col gap-4">
          {/* What needs a person sits in the heading row; each pill names its own window. */}
          <SectionHeader
            title={t("logs.dashboardSection", "Dashboard")}
            trailing={
              <div className="flex min-w-0 items-center gap-2">
                <OverviewAlertLine sections={attentionSections} />
                {periodControl}
              </div>
            }
            className={PAGE_EDGE}
          />

          <TileRow tiles={health} label={t("logs.healthStats", "Health stats")} />

          <div className="grid shrink-0 grid-cols-1 items-stretch gap-4 xl:grid-cols-2">
            <Card
              label={t("logs.statusMix", "Status mix")}
              ariaLabel={t("logs.workflowRunsByStatus", "Workflow runs by status")}
              title={
                columns.length > 0
                  ? t("logs.workflowRunsOverPeriod", "Workflow runs over {{period}}", {
                      period: period.phrase,
                    })
                  : t("logs.workflowRunsByStatusInPeriod", "Workflow runs by status · {{period}}", {
                      period: period.title,
                    })
              }
              linkLabel={t("logs.openWorkflowLogs", "Open workflow logs")}
              linkHref={overviewDrill("workflows", {}, window)}
            >
              {columns.length > 0 ? (
                <ActivityChart
                  columns={columns}
                  ariaLabel={t("logs.workflowRunsOverPeriod", "Workflow runs over {{period}}", {
                    period: period.phrase,
                  })}
                />
              ) : null}
              <MixBar
                segments={runSegments}
                ariaLabel={t("logs.workflowRunsByStatusLabel", "Workflow runs by status, {{period}}", {
                  period: period.title,
                })}
                emptyLabel={t("logs.noRunsInPeriod", "No runs in this period.")}
                legendOnly={columns.length > 0}
              />
            </Card>

            <Card
              label={t("logs.chatRounds", "Chat rounds")}
              ariaLabel={t("logs.chatRoundsByState", "Chat rounds by state")}
              title={t("logs.chatRoundsByStateInPeriod", "Chat rounds by state · {{period}}", {
                period: period.title,
              })}
              linkLabel={t("logs.openChatLogs", "Open chat logs")}
              linkHref={overviewDrill("chats", {}, window)}
            >
              <MixBar
                segments={chatSegments}
                ariaLabel={t("logs.chatRoundsByStateLabel", "Chat rounds by state, {{period}}", {
                  period: period.title,
                })}
                emptyLabel={t("logs.noScoredRoundsInPeriod", "No scored rounds in this period.")}
                fill
              />
            </Card>
          </div>

          <div className="grid shrink-0 grid-cols-1 gap-4 xl:grid-cols-2">
            <OverviewRankedWorkflows rows={workflowRankRows(rollups, orgRuns, overviewT)} window={window} />
            <OverviewRankedAgents rows={agentRankRows(agentStats, overviewT)} window={window} />
          </div>
        </section>
      </ScrollFade>
    </div>
  );
}
