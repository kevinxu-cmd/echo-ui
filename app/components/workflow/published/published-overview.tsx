/**
 * Published Overview page: the blocks in the order a newcomer's questions
 * arrive (design doc section 2.2) - what it does, what it touches, what you
 * get, is it any good. The start row the design called for is gone: it said
 * little the reader could act on, and its one action (webhook setup) now hangs
 * off the header menu, where it is reachable from every tab.
 *
 * Deliberately carries no run content: the output is described (authored prose
 * once the backend field lands, honest empty state until then) plus delivery
 * destinations derived from the definition, and the reliability strip shows
 * outcomes without any run's payload.
 */

import { type ReactNode } from "react";
import { ArrowRight, GitFork, Play } from "lucide-react";

import { useTimeZone } from "~/hooks/use-time-zone";
import { Button } from "~/components/ui/atoms/button";
import { Skeleton } from "~/components/ui/atoms/skeleton";
import { Spinner } from "~/components/ui/atoms/spinner";
import { ProviderIcon } from "~/components/icons/provider-icon";
import {
  formatCost,
  formatDurationMs,
  formatTokenCount,
  runStatusChip,
} from "~/lib/workflow-view";
import type { WorkflowDetail } from "~/lib/workflows.mappers";
import type { PublishedDraftVerb } from "~/components/workflow/workflow-draft-entry-logic";
import { useTranslation } from "react-i18next";
import { formatShortDate } from "~/utils/format";
import {
  formatSuccessRate,
  type ReliabilityStats,
  type WorkflowConnector,
} from "./published-overview-logic";
import { GhostOutcomeStrip } from "./published-skeleton";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/** Section heading voice shared by every Overview block (mockup micro-label). */
function SectionHead({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string | null;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-baseline gap-2">
      <h3 className="text-small font-bold uppercase tracking-[0.07em] text-[var(--text-muted)]">
        {title}
      </h3>
      {hint ? (
        <span className="text-small font-medium text-[var(--text-disabled)] tabular-nums">
          {hint}
        </span>
      ) : null}
      {action ? <div className="ml-auto flex items-center gap-1.5">{action}</div> : null}
    </div>
  );
}

/**
 * One reliability figure. A null value ghosts the number and its detail line
 * rather than printing a dash, which would read as a measured zero; the label
 * stays so the strip still says what will appear here.
 */
function MetricCell({
  label,
  value,
  detail,
  valueColor,
}: {
  label: string;
  /** null ghosts the figure. */
  value: string | null;
  detail: string | null;
  valueColor?: string;
}) {
  return (
    <div className="min-w-[132px] flex-1 border-solid border-[var(--bg-tertiary)] px-3.5 py-3 [&:not(:first-child)]:border-l">
      <p className="text-caption font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">
        {label}
      </p>
      {value != null ? (
        <p
          className="mt-1 text-[19px] font-semibold tracking-heading tabular-nums"
          style={{ color: valueColor ?? "var(--text-primary)" }}
        >
          {value}
        </p>
      ) : (
        // Matches the 19px value line's box so the strip does not reflow when
        // the first run lands.
        <span className="mt-1 flex h-[28px] items-center">
          <Skeleton pulse={false} className="h-[18px] w-[72px] rounded-[6px]" />
        </span>
      )}
      {detail != null ? (
        <p className="mt-0.5 text-caption font-medium text-[var(--text-disabled)] tabular-nums">
          {detail}
        </p>
      ) : (
        <span className="mt-0.5 flex h-[14px] items-center">
          <Skeleton pulse={false} className="h-[8px] w-[92px] rounded-[6px]" />
        </span>
      )}
    </div>
  );
}

function OutcomeStrip({ stats }: { stats: ReliabilityStats }) {
  const { t } = useTranslation("common");
  return (
    <div
      role="img"
      aria-label={t("workflow.published.lastOutcomesAria", "Last {{count}} outcomes, newest right", {
        count: stats.recentOutcomes.length,
      })}
      className="flex h-[15px] items-stretch gap-[3px]"
    >
      {stats.recentOutcomes.map((status, index) => {
        const chip = runStatusChip(status);
        return (
          <Tooltip key={index} label={chip.label}>
            <span
              className="w-[6px] rounded-[2px]"
              style={{
                backgroundColor: chip.color,
                // Half-opacity green baseline so failures and waits pop at full strength.
                opacity: status === "succeeded" ? 0.5 : 1,
              }}
            />
          </Tooltip>
        );
      })}
    </div>
  );
}

export function PublishedOverview({
  workflow,
  isOwnWorkflow,
  draftVerb,
  destinations,
  outputDescription,
  reliability,
  onRun,
  running,
  runDisabled,
  runDisabledReason,
  editing,
  onFork,
  onSeeAllRuns,
}: {
  workflow: WorkflowDetail;
  isOwnWorkflow: boolean;
  /** Fork shows under Run only when this is `fork`; the owner edits from the header. */
  draftVerb: PublishedDraftVerb;
  destinations: WorkflowConnector[];
  /** Authored output prose - null until the backend `output_description` field lands. */
  outputDescription: string | null;
  reliability: ReliabilityStats;
  /** Start a run of the active version - the primary action for every viewer. */
  onRun: () => void;
  /** A run is being started; the Run button waits rather than double-submitting. */
  running: boolean;
  runDisabled: boolean;
  runDisabledReason: string | null;
  /** A draft is being created; Edit and Fork wait rather than double-submitting. */
  editing: boolean;
  /**
   * The `fork` verb: take a separate copy into your own workspace. Omitted for a
   * community workflow, which is imported rather than edited, forked or run.
   */
  onFork?: () => void;
  /** Omitted for a community workflow, which has no runs to see. */
  onSeeAllRuns?: () => void;
}) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const hasWindow = reliability.recentOutcomes.length > 0;
  // Runs can exist without any having finished - the rate/duration/cost cells
  // have nothing to say until one does, and must say that rather than "0".
  const hasFinished = reliability.sampleSize > 0;

  const scopeHint = t("workflow.published.lastFinishedRuns", "last {{count}} finished runs", {
    count: reliability.sampleSize,
  });

  return (
    <div className="flex flex-col gap-7">
      {/* What it does - what it touches now lives in the identity row above. */}
      <section aria-label={t("workflow.published.whatItDoesAria", "What this workflow does")} className="flex flex-wrap items-start gap-4">
        <div className="min-w-[280px] flex-1">
          {workflow.description ? (
            // pre-line keeps the author's line breaks (descriptions are often
            // short lists) without honouring stray indentation.
            <p className="max-w-[64ch] whitespace-pre-line text-pretty text-paragraph text-[var(--text-primary)]">
              {workflow.description}
            </p>
          ) : (
            <p className="text-small text-[var(--text-secondary)]">
              {t("workflow.published.noDescription", "This workflow has no description yet.")}
            </p>
          )}
          <p className="mt-2 text-small font-medium text-[var(--text-disabled)]">
            {t("workflow.published.publishedByName", "Published by {{name}}", {
              name: isOwnWorkflow ? t("common.you", "you") : workflow.createdByName ?? t("common.unknown", "Unknown"),
            })}
            <span className="tabular-nums">
              {" · "}
              {t("workflow.published.updatedOn", "updated {{date}}", { date: formatShortDate(workflow.updatedAt, timeZone) })}
            </span>
            <span className="tabular-nums">
              {" · "}
              {t("workflow.card.runCount", {
                count: workflow.runCount,
                formatted: workflow.runCount.toLocaleString("en-US"),
                defaultValue: workflow.runCount === 1 ? "{{formatted}} run" : "{{formatted}} runs",
              })}
            </span>
          </p>
        </div>
        {/* Running it is the primary move for every viewer. A non-owner can also
            fork a separate copy under it; the owner edits from the header. */}
        {/* items-end, not stretch: each button sizes to its own label and the
            two stay flush with the page's right edge. */}
        {onFork ? (
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <Tooltip label={runDisabledReason ?? undefined}>
              <Button
                variant="primary"
                size="md"
                onClick={onRun}
                disabled={runDisabled || running}
                className="rounded-[10px] pl-2.5 pr-3"
              >
                {running ? (
                  <Spinner className="size-4" />
                ) : (
                  <Play className="size-4" strokeWidth={2} aria-hidden />
                )}
                {t("common.run", "Run")}
              </Button>
            </Tooltip>
            {draftVerb === "edit" ? null : (
              <Button
                variant="outline"
                size="sm"
                onClick={onFork}
                disabled={editing}
                className="rounded-[8px] pl-2 pr-2.5"
              >
                {editing ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <GitFork className="size-3.5" strokeWidth={2} aria-hidden />
                )}
                {t("common.fork", "Fork")}
              </Button>
            )}
          </div>
        ) : null}
      </section>

      {/* What you get */}
      <section aria-label={t("workflow.published.whatYouGet", "What you get")} className="flex flex-col gap-2.5">
        <SectionHead title={t("workflow.published.whatYouGet", "What you get")} />
        <div className="flex flex-col gap-3 rounded-[12px] border border-solid border-[var(--border-subtle)] px-4 py-3.5">
          {outputDescription ? (
            <p className="max-w-[68ch] text-body leading-[1.6] text-[var(--text-primary)]">
              {outputDescription}
            </p>
          ) : (
            <p className="text-small leading-[1.5] text-[var(--text-secondary)]">
              {t("workflow.published.noOutputDescription", "The author hasn't described this workflow's output yet.")}
            </p>
          )}
          {destinations.length > 0 ? (
            <div>
              <p className="text-caption font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                {t("workflow.published.deliveredTo", "Delivered to")}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {destinations.map((destination) => (
                  <span
                    key={destination.id}
                    className="inline-flex items-center gap-1.5 rounded-md shadow-elevation-0 bg-[var(--bg-secondary)] px-[8px] py-[4px] text-small font-medium text-[var(--text-primary)]"
                  >
                    <ProviderIcon slug={destination.iconSlug} size={12} />
                    {destination.label}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* Is it reliable */}
      <section aria-label={t("workflow.published.isItReliable", "Is it reliable")} className="flex flex-col gap-2.5">
        <SectionHead
          title={t("workflow.published.isItReliable", "Is it reliable")}
          hint={hasWindow ? scopeHint : null}
          action={
            onSeeAllRuns ? (
              <Button
                variant="outline"
                size="sm"
                onClick={onSeeAllRuns}
                className="rounded-[8px] pl-2.5 pr-2"
              >
                {t("workflow.published.seeAllRuns", "See all runs")}
                <ArrowRight className="size-3.5" strokeWidth={2} aria-hidden />
              </Button>
            ) : null
          }
        />
        {/* The strip always renders: ghosted figures preview what will land
            here, which reads better than a bordered "nothing yet" box. */}
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap overflow-hidden rounded-[12px] bg-[var(--bg-secondary)]">
            <MetricCell
              label={t("workflow.published.succeeds", "Succeeds")}
              value={formatSuccessRate(reliability.successRate)}
              valueColor="var(--accent-dark-green)"
              detail={
                hasFinished
                  ? t("workflow.published.finishedRuns", "{{count}} finished runs", {
                      count: reliability.sampleSize,
                    })
                  : null
              }
            />
            <MetricCell
              label={t("workflow.published.typicallyTakes", "Typically takes")}
              value={hasFinished ? formatDurationMs(reliability.medianDurationMs) : null}
              detail={
                reliability.p95DurationMs != null
                  ? t("workflow.published.slowestFivePercent", "slowest 5% · {{duration}}", {
                      duration: formatDurationMs(reliability.p95DurationMs),
                    })
                  : null
              }
            />
            <MetricCell
              label={t("workflow.published.costsAbout", "Costs about")}
              value={reliability.meanCost != null ? formatCost(reliability.meanCost) : null}
              detail={
                reliability.meanTokens != null
                  ? t("workflow.published.perRunTokens", "per run · {{tokens}} tokens", {
                      tokens: formatTokenCount(Math.round(reliability.meanTokens)),
                    })
                  : null
              }
            />
            <div className="min-w-[168px] flex-1 border-solid border-[var(--bg-tertiary)] px-3.5 py-3 [&:not(:first-child)]:border-l">
              <p className="text-caption font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                {hasWindow
                  ? t("workflow.published.lastRuns", "Last {{count}} runs", {
                      count: reliability.recentOutcomes.length,
                    })
                  : t("workflow.published.recentRuns", "Recent runs")}
              </p>
              <div className="mt-2">
                {hasWindow ? <OutcomeStrip stats={reliability} /> : <GhostOutcomeStrip />}
              </div>
              {hasWindow ? (
                <p className="mt-1.5 text-caption font-medium text-[var(--text-disabled)] tabular-nums">
                  {t("workflow.published.failedAwaiting", "{{failed}} failed · {{waiting}} awaiting approval", {
                    failed: reliability.recentFailed,
                    waiting: reliability.recentWaiting,
                  })}
                </p>
              ) : (
                <span className="mt-1.5 flex h-[14px] items-center">
                  <Skeleton pulse={false} className="h-[8px] w-[104px] rounded-[6px]" />
                </span>
              )}
            </div>
          </div>
          {!hasFinished ? (
            <p className="px-1 text-[11px] font-medium text-[var(--text-disabled)]">
              {hasWindow
                ? t("workflow.published.figuresAfterFinish", "Figures appear once a run finishes.")
                : t("workflow.published.figuresAfterFirstRun", "Figures appear after the first run.")}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
