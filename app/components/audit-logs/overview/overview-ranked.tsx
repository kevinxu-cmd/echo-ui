import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { OVERVIEW_CARD } from "~/components/audit-logs/overview/card-chrome";
import { Meter, MicroBars } from "~/components/audit-logs/overview/micro-viz";
import { StatusStrip } from "~/components/audit-logs/overview/status-strip";
import { EmptyState } from "~/components/ui/molecules/empty-state";
import { ECHO_STATE_COLORS, echoStateFromScore } from "~/utils/echo-fsm-colors";
import { compactNumber, formatPercent } from "~/utils/audit-logs-format";
import {
  agentProblems,
  MISSING,
  overviewDrill,
  workflowProblems,
  type AgentRankRow,
  type OverviewWindow,
  type WorkflowRankRow,
} from "~/utils/audit-logs-overview";
import { cn } from "~/utils/cn";

const RATE_ALARM = 0.2;

const RANKED_STRIP_CAP = 20;

const WORKFLOW_GRID =
  "grid min-w-0 grid-cols-[minmax(0,1fr)_auto_2.5rem_3rem] items-center gap-3 px-3";
const AGENT_GRID =
  "grid min-w-0 grid-cols-[minmax(0,1fr)_5rem_3rem_3rem_3rem] items-center gap-3 px-3";

function Card({
  title,
  footer,
  children,
}: {
  title: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn("flex min-w-0 flex-col gap-1 p-3", OVERVIEW_CARD)}
    >
      <p className="overflow-x-clip text-ellipsis whitespace-nowrap text-body font-medium text-[var(--text-primary)]">{title}</p>
      {children}
      {footer}
    </section>
  );
}

function CleanFooter({ text, href }: { text: string; href: string }) {
  return (
    <Link
      to={href}
      prefetch="intent"
      className="mt-0.5 flex min-w-0 items-center gap-1 rounded-[6px] px-3 py-1 text-[11px] leading-4 text-[var(--text-muted)] no-underline transition-colors duration-fast ease-out hover:text-[var(--text-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
    >
      <span className="min-w-0 truncate">{text}</span>
      <span aria-hidden>→</span>
    </Link>
  );
}

function HeaderRow({ gridClass, columns }: { gridClass: string; columns: ReactNode[] }) {
  return (
    <div
      className={cn(
        gridClass,
        "h-7 text-[11px] font-semibold uppercase leading-4 tracking-wide text-[var(--text-muted)]",
      )}
    >
      {columns}
    </div>
  );
}

export function OverviewRankedWorkflows({
  rows,
  window,
}: {
  rows: WorkflowRankRow[];
  window: OverviewWindow;
}) {
  const { t } = useTranslation("common");
  const { problems, clean } = workflowProblems(rows);

  return (
    <Card
      title={t("logs.rankedWorkflowsTitle", "Workflows needing attention")}
      footer={
        clean > 0 ? (
          <CleanFooter
            text={t("logs.rankedWorkflowsClean", { count: clean })}
            href={overviewDrill("workflows", {}, window)}
          />
        ) : null
      }
    >
      <HeaderRow
        gridClass={WORKFLOW_GRID}
        columns={[
          <span key="name" className="truncate">
            {t("logs.workflow", "Workflow")}
          </span>,
          <span key="strip" className="truncate text-right">
            {t("logs.recentRuns", "Recent runs")}
          </span>,
          <span key="meter" aria-hidden />,
          <span key="rate" className="truncate text-right">
            {t("logs.rate", "Rate")}
          </span>,
        ]}
      />
      {problems.length === 0 ? (
        <EmptyState
          size="compact"
          surface="dashed"
          title={
            rows.length === 0
              ? t("logs.noWorkflowRanInPeriod", "No workflow ran in this period.")
              : t("logs.everyWorkflowRanClean", "Every workflow ran clean.")
          }
        />
      ) : (
        <div className="flex min-w-0 flex-col">
          {problems.map((row, index) => {
            const alarming = row.rate != null && row.rate >= RATE_ALARM;
            return (
              <Link
                key={row.workflowId}
                to={overviewDrill("workflows", { workflow_id: row.workflowId }, window)}
                prefetch="intent"
                aria-label={t("logs.rankedWorkflowRowLabel", {
                  name: row.name,
                  runs: t("logs.nRuns", { count: row.total }),
                  outcome:
                    row.rate == null
                      ? t("logs.noFinishedRuns", "no finished runs")
                      : t("logs.failureRate", { pct: formatPercent(row.rate).replace(/%$/, "") }),
                })}
                className={cn(
                  WORKFLOW_GRID,
                  "h-10 rounded-[10px] no-underline transition-colors duration-fast ease-out hover:bg-[var(--row-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                  index < problems.length - 1 &&
                    "border-b border-solid border-[var(--border-subtle)]",
                )}
              >
                <span className="min-w-0">
                  <span className="block overflow-x-clip text-ellipsis whitespace-nowrap text-body font-medium text-[var(--text-primary)]">
                    {row.name}
                  </span>
                  <span className="block truncate text-[11px] leading-4 text-[var(--text-muted)]">
                    {row.secondary}
                    {row.secondary ? " · " : null}
                    {t("logs.nRunsCompact", { count: row.total, n: compactNumber(row.total) })}
                    {row.waitingCount > 0 ? (
                      <>
                        {" · "}
                        <span className="text-[var(--text-secondary)]">
                          {t("logs.nWaiting", { count: row.waitingCount })}
                        </span>
                      </>
                    ) : null}
                  </span>
                </span>
                <StatusStrip
                  statuses={row.statuses}
                  max={RANKED_STRIP_CAP}
                  className="justify-end"
                />
                <Meter
                  ratio={row.rate ?? 0}
                  color={alarming ? "var(--accent-red)" : "var(--text-disabled)"}
                  width={40}
                  height={6}
                />
                <span
                  className={cn(
                    "truncate text-right text-small tabular-nums",
                    alarming ? "font-semibold text-[var(--text-primary)]" : "text-[var(--text-secondary)]",
                  )}
                >
                  {row.rate == null ? MISSING : formatPercent(row.rate)}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function OverviewRankedAgents({
  rows,
  window,
}: {
  rows: AgentRankRow[];
  window: OverviewWindow;
}) {
  const { t } = useTranslation("common");
  const { problems, clean } = agentProblems(rows);

  return (
    <Card
      title={t("logs.rankedAgentsTitle", "Agents drifting")}
      footer={
        clean > 0 ? (
          <CleanFooter
            text={t("logs.rankedAgentsClean", { count: clean })}
            href={overviewDrill("chats", {}, window)}
          />
        ) : null
      }
    >
      <HeaderRow
        gridClass={AGENT_GRID}
        columns={[
          <span key="name" className="truncate">
            {t("logs.agent", "Agent")}
          </span>,
          <span key="bar" className="truncate">
            {t("logs.rounds", "Rounds")}
          </span>,
          <span key="drift" className="truncate text-right">
            {t("logs.drift", "Drift")}
          </span>,
          <span key="score" className="truncate text-right">
            {t("logs.score", "Score")}
          </span>,
          <span key="chats" className="truncate text-right">
            {t("logs.chats", "Chats")}
          </span>,
        ]}
      />
      {problems.length === 0 ? (
        <EmptyState
          size="compact"
          surface="dashed"
          title={
            rows.length === 0
              ? t("logs.noAgentChattedInPeriod", "No agent held a chat in this period.")
              : t("logs.everyAgentInRange", "Every agent stayed within range.")
          }
        />
      ) : (
        <div className="flex min-w-0 flex-col">
          {problems.map((row, index) => {
            const state = row.avgScore == null ? null : echoStateFromScore(row.avgScore);
            return (
              <Link
                key={row.agentId}
                to={overviewDrill("chats", { agent_id: row.agentId }, window)}
                prefetch="intent"
                aria-label={t("logs.rankedAgentRowLabel", {
                  name: row.name,
                  drift:
                    row.driftRate == null
                      ? t("logs.noScoredRounds", "no scored rounds")
                      : t("logs.driftRateValue", { rate: formatPercent(row.driftRate) }),
                  chats: t("logs.nChats", { count: row.sessions }),
                })}
                className={cn(
                  AGENT_GRID,
                  "h-10 rounded-[10px] no-underline transition-colors duration-fast ease-out hover:bg-[var(--row-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                  index < problems.length - 1 &&
                    "border-b border-solid border-[var(--border-subtle)]",
                )}
              >
                <span className="min-w-0">
                  <span className="block overflow-x-clip text-ellipsis whitespace-nowrap text-body font-medium text-[var(--text-primary)]">
                    {row.name}
                  </span>
                  <span className="block truncate text-[11px] leading-4 text-[var(--text-muted)]">
                    {t("logs.nRoundsCompact", { count: row.rounds, n: compactNumber(row.rounds) })}
                  </span>
                </span>
                <MicroBars segments={row.segments} height={16} barWidth={8} />
                <span className="truncate text-right text-small tabular-nums text-[var(--text-secondary)]">
                  {row.driftRate == null ? MISSING : formatPercent(row.driftRate)}
                </span>
                <span
                  className="truncate text-right text-small font-medium tabular-nums"
                  style={{
                    color: state == null ? "var(--text-secondary)" : ECHO_STATE_COLORS[state],
                  }}
                >
                  {row.avgScore == null ? MISSING : row.avgScore.toFixed(1)}
                </span>
                <span className="truncate text-right text-small tabular-nums text-[var(--text-secondary)]">
                  {compactNumber(row.sessions)}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </Card>
  );
}
