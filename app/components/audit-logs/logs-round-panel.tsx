import { useEffect } from "react";
import { useFetcher } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, FileDown } from "lucide-react";

import { ScrollFade } from "~/components/scroll-fade";
import { Button } from "~/components/ui/atoms/button";
import { Skeleton } from "~/components/ui/atoms/skeleton";
import { Callout } from "~/components/ui/molecules/callout";
import { DetailPanel, PanelSection } from "~/components/ui/organisms/detail-panel";
import { EchoStatePill } from "~/components/audit-logs/echo-state-pill";
import { ECHO_STATE_COLORS, echoStateLabel, type EchoState } from "~/utils/echo-fsm-colors";
import type {
  LogRoundDetail,
  LogRoundEvent,
  LogRoundSummary,
  LogSessionMeta,
} from "~/lib/audit-logs.types";
import type { RoundLoaderData } from "~/routes/api.audit-logs-round";
import { cn } from "~/utils/cn";
import { downloadBlob } from "~/lib/download.client";
import { buildRoundCsv, splitTopicStreak } from "./logs-round-export";
import {
  alignmentScoreMovement,
  isTextEntryTarget,
  roundNavTargets,
} from "./logs-round-quick-view-logic";
import {
  ClampedText,
  Fact,
  FactList,
  MonoBlock,
  PanelEmptyLine,
  PanelHero,
  PanelQuote,
} from "./panel-blocks";

const ECHO_STATE_SET = new Set<string>(Object.keys(ECHO_STATE_COLORS));

function isEchoState(value: string): value is EchoState {
  return ECHO_STATE_SET.has(value);
}

function TransitionStateToken({ value }: { value: string | undefined }) {
  if (value != null && isEchoState(value)) {
    return <EchoStatePill state={value} />;
  }
  return (
    <div className="inline-flex items-center rounded-md shadow-elevation-0 border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-[8px] py-[4px]">
      <span className="text-small font-medium leading-none text-[var(--text-secondary)]">
        {value ?? "-"}
      </span>
    </div>
  );
}

function formatMetric(
  value: number | undefined | null,
  loading: boolean,
  pending: boolean,
  formatter: (n: number) => string = String,
): string {
  if (pending) return "-";
  if (loading) return "...";
  if (typeof value === "number") return formatter(value);
  return "-";
}

const formatScore = (n: number) => n.toFixed(1);

function topicStreakDisplay(
  streak: number | undefined | null,
  loading: boolean,
): { onTopic: string; offTopic: string } {
  if (loading) return { onTopic: "...", offTopic: "..." };
  const counts = splitTopicStreak(streak);
  if (counts == null) return { onTopic: "-", offTopic: "-" };
  return { onTopic: String(counts.onTopic), offTopic: String(counts.offTopic) };
}

function AlignmentHero({
  score,
  state,
  movement,
  color,
}: {
  score: string;
  state: EchoState | null;
  movement: { previous: number; current: number } | null;
  color: string;
}) {
  const { t } = useTranslation("common");
  return (
    <PanelHero label={t("logs.alignmentScore", "Alignment score")} value={score} color={color}>
      {state != null ? <EchoStatePill state={state} /> : null}
      {movement != null ? (
        <span className="text-small leading-[18px] tabular-nums text-[var(--text-muted)]">
          {t("logs.scoreFrom", "from {{score}}", { score: formatScore(movement.previous) })}
        </span>
      ) : null}
    </PanelHero>
  );
}

function StateTransitionEvent({ ev }: { ev: LogRoundEvent }) {
  const reason = ev.transitionReason?.trim() || ev.reason?.trim() || "-";
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <TransitionStateToken value={ev.from} />
        <ArrowRight
          className="size-3.5 shrink-0 text-[var(--text-disabled)]"
          strokeWidth={2}
          aria-hidden
        />
        <TransitionStateToken value={ev.to} />
      </div>
      <MonoBlock value={reason} />
    </div>
  );
}

type RoundDetailBodyProps = {
  summary: LogRoundSummary;
  round: LogRoundDetail | null;
  detail: LogRoundDetail | null;
  detailSkeleton: boolean;
  loadingDetail: boolean;
  scoringPending: boolean;
  loadError: string | null;
  session: LogSessionMeta;
  roundSummaries: LogRoundSummary[];
  roundIndex: number;
};

function RoundDetailBody({
  summary,
  round,
  detail,
  detailSkeleton,
  loadingDetail,
  scoringPending,
  loadError,
  session,
  roundSummaries,
  roundIndex,
}: RoundDetailBodyProps) {
  const { t } = useTranslation("common");
  const display: LogRoundSummary = round ?? summary;
  const detailIsStale = round == null && detail != null;
  const staleSectionClass = cn(
    "transition-opacity duration-base ease-out motion-reduce:transition-none",
    detailIsStale && "opacity-60",
  );
  const promptText = display.userContent?.trim() || "-";
  const assistantText = (display.assistantReply ?? detail?.assistantReply)?.trim() ?? "";
  const events = detail?.events ?? [];
  const topicStreaks = topicStreakDisplay(detail?.topicStreak, detailSkeleton || scoringPending);
  const metricsLoading = loadingDetail || scoringPending;
  const scoreValue = round?.alignmentScore ?? summary.alignmentScore;
  const scoreDisplay = formatMetric(
    scoreValue,
    loadingDetail && typeof scoreValue !== "number",
    scoringPending,
    formatScore,
  );
  const heroState = !scoringPending && display.state != null ? display.state : null;
  const heroColor = heroState != null ? ECHO_STATE_COLORS[heroState] : "var(--text-secondary)";
  const movement = alignmentScoreMovement(roundSummaries, roundIndex, scoreValue);

  return (
    <>
      <PanelSection>
        <AlignmentHero
          score={scoreDisplay}
          state={heroState}
          movement={movement}
          color={heroColor}
        />
        {loadError ? (
          <Callout variant="inline" size="md" tone="danger">
            {loadError}
          </Callout>
        ) : null}
        {scoringPending ? (
          <p className="text-body text-[var(--text-secondary)]">
            {t(
              "logs.scoringInProgress",
              "Echo alignment scoring is still in progress for this round.",
            )}
          </p>
        ) : null}
      </PanelSection>

      <PanelSection
        label={t("logs.stateTransition", "State transition")}
        className={staleSectionClass}
        aria-busy={detailSkeleton || undefined}
      >
        {detailSkeleton ? (
          <Skeleton shape="block" height={54} />
        ) : events.length === 0 ? (
          <PanelEmptyLine>
            {t("logs.noStateTransition", "No state transition for this round.")}
          </PanelEmptyLine>
        ) : (
          <div className="flex flex-col gap-3">
            {events.map((ev, i) => (
              <StateTransitionEvent key={i} ev={ev} />
            ))}
          </div>
        )}
        <FactList className="mt-1">
          <Fact label={t("logs.onTopicStreak", "On topic streak")} value={topicStreaks.onTopic} />
          <Fact
            label={t("logs.offTopicStreak", "Off topic streak")}
            value={topicStreaks.offTopic}
          />
        </FactList>
      </PanelSection>

      <PanelSection label={t("logs.prompt", "Prompt")}>
        <PanelQuote>
          <ClampedText
            text={promptText}
            clampLines={6}
            textClassName="font-medium text-[var(--text-primary)]"
          />
        </PanelQuote>
      </PanelSection>

      <PanelSection
        label={t("logs.reply", "Reply")}
        className={staleSectionClass}
        aria-busy={(!assistantText && loadingDetail) || undefined}
      >
        {assistantText ? (
          <ClampedText
            text={assistantText}
            clampLines={12}
            textClassName="text-small leading-[20px] text-[var(--text-secondary)]"
          />
        ) : loadingDetail ? (
          <Skeleton shape="block" height={132} />
        ) : (
          <PanelEmptyLine>{t("logs.noReplyRecorded", "No reply recorded.")}</PanelEmptyLine>
        )}
      </PanelSection>

      <PanelSection label={t("logs.roundMetadata", "Metadata")} className={staleSectionClass}>
        <FactList>
          <Fact label={t("logs.agent", "Agent")} value={session.agent} title={session.agent} />
          <Fact label={t("logs.model", "Model")} value={session.model} title={session.model} />
          <Fact
            label={t("logs.latency", "Latency")}
            value={
              typeof display.latencyMs === "number"
                ? `${display.latencyMs.toLocaleString("en-US")}ms`
                : metricsLoading
                  ? "..."
                  : "-"
            }
          />
          <Fact
            label={t("logs.inputTokens", "Input tokens")}
            value={formatMetric(detail?.inputTokens, detailSkeleton, scoringPending)}
          />
          <Fact
            label={t("logs.outputTokens", "Output tokens")}
            value={formatMetric(detail?.completionTokens, detailSkeleton, scoringPending)}
          />
        </FactList>
      </PanelSection>
    </>
  );
}

type LogsRoundPanelProps = {
  open: boolean;
  onClose: () => void;
  chatId: string;
  roundIndex: number;
  session: LogSessionMeta;
  roundSummaries: LogRoundSummary[];
  onNavigateToRound?: (index: number) => void;
};

/**
 * The details of one round of a chat, in a panel beside the rounds table: its
 * alignment score and state transition, the prompt and the reply, and details
 * such as the agent, model, latency, and tokens. Previous and Next, or the Left
 * and Right arrow keys, step through the rounds, and the round can be exported
 * as a CSV file.
 */
export function LogsRoundPanel({
  open,
  onClose,
  chatId,
  roundIndex,
  session,
  roundSummaries,
  onNavigateToRound,
}: LogsRoundPanelProps) {
  const { t } = useTranslation("common");
  const fetcher = useFetcher<RoundLoaderData>();
  const summary = roundSummaries[roundIndex];
  const totalRounds = roundSummaries.length;
  const nav = roundNavTargets(roundIndex, totalRounds);

  const roundMatches = fetcher.data?.chatId === chatId && fetcher.data?.roundIndex === roundIndex;
  const round: LogRoundDetail | null = roundMatches ? (fetcher.data?.round ?? null) : null;
  const loadError =
    roundMatches && fetcher.state === "idle" && fetcher.data?.error ? fetcher.data.error : null;
  const scoringPending = roundMatches
    ? (fetcher.data?.scoringPending ?? summary?.scoringPending ?? round?.scoringPending ?? false)
    : (summary?.scoringPending ?? false);
  const loadingDetail =
    open && summary != null && !scoringPending && (fetcher.state !== "idle" || !roundMatches);

  useEffect(() => {
    if (!open || !chatId) return;
    const path = `/api/audit-logs/${encodeURIComponent(chatId)}/round/${roundIndex}`;
    const alreadyLoaded =
      fetcher.data?.chatId === chatId && fetcher.data?.roundIndex === roundIndex;
    if (alreadyLoaded || fetcher.state !== "idle") return;
    fetcher.load(path);
  }, [open, chatId, roundIndex, fetcher]);

  useEffect(() => {
    if (!open || onNavigateToRound == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (isTextEntryTarget(e.target)) return;
      const target = e.key === "ArrowLeft" ? nav.previous : nav.next;
      if (target == null) return;
      e.preventDefault();
      onNavigateToRound(target);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onNavigateToRound, nav.previous, nav.next]);

  const staleDetail =
    !roundMatches && fetcher.data?.chatId === chatId ? (fetcher.data?.round ?? null) : null;
  const detail = round ?? (loadingDetail ? staleDetail : null);

  const exportRoundCsv = () => {
    if (round == null) return;
    downloadBlob(
      new Blob([buildRoundCsv(round)], { type: "text/csv;charset=utf-8" }),
      `${session.runId}-round-${round.round + 1}.csv`,
    );
  };

  const exportDialogJson = () => {
    if (round == null) return;
    const payload = {
      round: round.round + 1,
      userContent: round.userContent ?? "",
      assistantReply: round.assistantReply ?? "",
    };
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
      `${session.runId}-round-${round.round + 1}-dialog.json`,
    );
  };

  const stateLabel =
    summary == null || scoringPending || summary.state == null
      ? t("logs.scoringPending", "Scoring pending")
      : t(`echo.${summary.state}`, echoStateLabel(summary.state));

  return (
    <DetailPanel
      open={open && summary != null}
      onClose={onClose}
      ariaLabel={t("logs.roundDetail", "Round detail")}
      header={{
        title:
          summary != null
            ? t("logs.roundOfTotal", "Round {{current}} of {{total}}", {
                current: summary.round + 1,
                total: totalRounds,
              })
            : undefined,
        meta: summary != null ? stateLabel : undefined,
        nav:
          onNavigateToRound != null
            ? {
                onPrev: () => {
                  if (nav.previous != null) onNavigateToRound(nav.previous);
                },
                onNext: () => {
                  if (nav.next != null) onNavigateToRound(nav.next);
                },
                hasPrev: nav.previous != null,
                hasNext: nav.next != null,
              }
            : undefined,
      }}
      scroll={false}
      footer={
        <>
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={exportRoundCsv}
            disabled={round == null}
          >
            <FileDown className="size-4 shrink-0" strokeWidth={2} aria-hidden />
            {t("logs.exportCsv", "Export CSV")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={exportDialogJson}
            disabled={round == null}
          >
            <FileDown className="size-4 shrink-0" strokeWidth={2} aria-hidden />
            {t("logs.exportDialog", "Export Dialog")}
          </Button>
        </>
      }
    >
      {summary != null ? (
        <ScrollFade
          className="flex min-h-0 flex-1 flex-col overflow-y-auto"
          aria-busy={loadingDetail || undefined}
        >
          <RoundDetailBody
            summary={summary}
            round={round}
            detail={detail}
            detailSkeleton={loadingDetail && detail == null}
            loadingDetail={loadingDetail}
            scoringPending={scoringPending}
            loadError={loadError}
            session={session}
            roundSummaries={roundSummaries}
            roundIndex={roundIndex}
          />
        </ScrollFade>
      ) : null}
    </DetailPanel>
  );
}
