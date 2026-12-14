import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Spinner } from "~/components/ui/atoms/spinner";
import { threadHref } from "~/lib/chat-routes";
import type { LogChatRow, LogRoundSummary, LogSessionMeta } from "~/lib/audit-logs.types";
import { EchoStatePill } from "~/components/audit-logs/echo-state-pill";
import type { EchoState } from "~/utils/echo-fsm-colors";
import { formatStartedAt } from "~/utils/audit-logs-format";
import {
  LOGS_PREVIEW_CHART_H,
  LogsChart,
  LogsChartSeriesLegend,
  LogsChartStateLegend,
} from "./logs-chart";
import { Tooltip } from "~/components/ui/molecules/tooltip";

function MetaDot() {
  return (
    <span className="text-small text-[var(--text-disabled)]" aria-hidden>
      ·
    </span>
  );
}

function LogsSessionSummaryStrip({
  session,
  chatId,
  now,
  timeZone,
}: {
  session: LogSessionMeta;
  chatId: string;
  now: number;
  timeZone: string;
}) {
  const { t, i18n } = useTranslation("common");
  const { summary } = session;
  const chips: { state: EchoState; label: string }[] = [];
  if (summary.stableRounds > 0) {
    chips.push({
      state: "stable",
      label: t("logs.nStableRounds", "{{count}} stable", { count: summary.stableRounds }),
    });
  }
  if (summary.driftRounds > 0) {
    chips.push({
      state: "mildDrift",
      label: t("logs.nDriftRounds", "{{count}} drift", { count: summary.driftRounds }),
    });
  }
  if (summary.refusalRounds > 0) {
    chips.push({
      state: "assistantRefusal",
      label: t("logs.nRefusalRounds", "{{count}} refusal", { count: summary.refusalRounds }),
    });
  }

  const metaClass = "whitespace-nowrap font-mono text-small font-medium leading-4 tracking-mono text-[var(--text-secondary)]";

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      {chips.map((chip) => (
        <EchoStatePill key={chip.state} state={chip.state} label={chip.label} />
      ))}
      {chips.length > 0 ? <MetaDot /> : null}
      <span className={metaClass}>
        {session.agent}
      </span>
      <MetaDot />
      <span className={metaClass}>
        {t("logs.nRounds", "{{count}} rounds", { count: summary.totalRounds })}
      </span>
      {session.model ? (
        <>
          <MetaDot />
          <Tooltip label={session.model}>
            <span className={`${metaClass} truncate`}>
              {session.model}
            </span>
          </Tooltip>
        </>
      ) : null}
      <MetaDot />
      <time className={metaClass} dateTime={session.startedAt}>
        {t("logs.startedAt", "Started {{when}}", {
          when: formatStartedAt(session.startedAt, now, timeZone, i18n.language),
        })}
      </time>
      <MetaDot />
      <Link
        to={threadHref(chatId)}
        prefetch="intent"
        className="whitespace-nowrap text-small font-medium leading-4 text-[var(--accent-blue)] transition-colors duration-fast ease-out hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        {t("logs.viewChat", "View chat")}
      </Link>
    </div>
  );
}

/** The session header and alignment chart at the top of a chat's session view. */
export function LogsChartPanel({
  chatTitle,
  chatId,
  session,
  roundSummaries,
  selectedRound = null,
  onSelectRound,
  highlightedRound = null,
  onHighlightRound,
  now,
  timeZone,
}: {
  chatTitle: string;
  chatId: string;
  session: LogSessionMeta;
  roundSummaries: LogRoundSummary[];
  selectedRound?: number | null;
  onSelectRound?: (round: number) => void;
  highlightedRound?: number | null;
  onHighlightRound?: (round: number | null) => void;
  now: number;
  timeZone: string;
}) {
  return (
    <div className="flex shrink-0 flex-col gap-2 border-b border-solid border-[var(--border-subtle)] px-5 pb-3 pt-4">
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <Tooltip label={chatTitle}>
            <h2
              className="min-w-0 truncate text-h7 text-[var(--text-secondary)]"
            >
              {chatTitle}
            </h2>
          </Tooltip>
          <LogsChartSeriesLegend />
        </div>
        <LogsSessionSummaryStrip session={session} chatId={chatId} now={now} timeZone={timeZone} />
      </div>
      <LogsChart
        rounds={roundSummaries}
        selectedRound={selectedRound}
        onSelectRound={onSelectRound}
        highlightedRound={highlightedRound}
        onHighlightRound={onHighlightRound}
      />
      <LogsChartStateLegend />
    </div>
  );
}

/**
 * The alignment chart above the chats table on the Audit Logs page's Chat logs
 * tab. It previews one chat's session: the selected row's, or by default the
 * first row's. Clicking a table row swaps the chart, and double-clicking opens
 * the session view.
 */
export function LogsListChartPanel({
  chat,
  roundSummaries,
  loading,
  error,
  now,
  timeZone,
}: {
  chat: LogChatRow | null;
  roundSummaries: LogRoundSummary[];
  loading: boolean;
  error: string | null;
  now: number;
  timeZone: string;
}) {
  const { t, i18n } = useTranslation("common");
  const metaClass = "whitespace-nowrap text-small font-medium leading-4 text-[var(--text-secondary)]";

  return (
    <div className="flex shrink-0 flex-col gap-2 px-5 pb-3 pt-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <Tooltip label={chat?.title}>
            <h2 className="min-w-0 truncate font-body text-h7 tracking-body text-[var(--text-secondary)]">
              {chat?.title ?? t("logs.noSessions", "No sessions")}
            </h2>
          </Tooltip>
          <LogsChartSeriesLegend />
        </div>
        {chat != null ? (
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className={metaClass}>{chat.agent}</span>
            <MetaDot />
            <span className={metaClass}>{t("logs.nRounds", "{{count}} rounds", { count: chat.totalRounds })}</span>
            {chat.model ? (
              <>
                <MetaDot />
                <Tooltip label={chat.model}>
                  <span className={`${metaClass} truncate`}>
                    {chat.model}
                  </span>
                </Tooltip>
              </>
            ) : null}
            <MetaDot />
            <time className={metaClass} dateTime={chat.startedAt}>
              {t("logs.startedAt", "Started {{when}}", {
                when: formatStartedAt(chat.startedAt, now, timeZone, i18n.language),
              })}
            </time>
          </div>
        ) : null}
      </div>
      {chat == null ? (
        <div className="flex items-center justify-center" style={{ height: LOGS_PREVIEW_CHART_H }}>
          <p className="text-small text-[var(--text-secondary)]" aria-live="polite">
            {t("logs.noSessionToDisplay", "No session to display.")}
          </p>
        </div>
      ) : (
        <>
          {loading || error != null ? (
            <div className="flex items-center justify-center gap-2" style={{ height: LOGS_PREVIEW_CHART_H }}>
              {error == null ? <Spinner className="text-[var(--text-muted)]" /> : null}
              <p className="text-small text-[var(--text-secondary)]" aria-live="polite">
                {error ?? t("logs.loadingRoundsEllipsis", "Loading rounds…")}
              </p>
            </div>
          ) : (
            <LogsChart rounds={roundSummaries} height={LOGS_PREVIEW_CHART_H} />
          )}
          <LogsChartStateLegend />
        </>
      )}
    </div>
  );
}
