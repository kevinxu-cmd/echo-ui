import { useState, useEffect } from "react";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  AgentEvalScoresCluster,
  agentEvalGaugeStrokeColor,
} from "~/components/agent/agent-eval-gauges";
import {
  computeOverallEvalScore,
  hasGoldenSuiteScores,
  hasMeaningfulEvalScores,
  hasOverallEvalScore,
  type EvalScoresData,
} from "~/utils/eval-scores";
import type { GoldenCase } from "~/utils/golden-cases";
import { Button } from "~/components/ui/atoms/button";
import { Card } from "~/components/ui/molecules/card";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export type { EvalScoresData } from "~/utils/eval-scores";
export {
  hasMeaningfulEvalScores,
  parseEvalScoresFromDb,
  computeEvalComposite,
  computeOverallEvalScore,
  hasOverallEvalScore,
} from "~/utils/eval-scores";

function OverallScoreRing({ score }: { score: number }) {
  const color = agentEvalGaugeStrokeColor(score);
  const circumference = 2 * Math.PI * 28;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const offset = circumference * (1 - pct);

  return (
    <div className="relative flex shrink-0 items-center justify-center" style={{ width: 80, height: 80 }}>
      <svg width={80} height={80} viewBox="0 0 80 80" className="-rotate-90" aria-hidden>
        <circle cx={40} cy={40} r={28} fill="none" stroke="var(--border-subtle)" strokeWidth={6} />
        <circle
          cx={40}
          cy={40}
          r={28}
          fill="none"
          stroke={color}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <span
        className="pointer-events-none absolute text-[22px] font-semibold tabular-nums leading-none text-[var(--text-primary)]"
        aria-hidden
      >
        {score}
      </span>
    </div>
  );
}

const actionBtnClass = (minWidthClass = "min-w-[5.25rem]") =>
  `${minWidthClass} gap-1.5 rounded-[8px] border-[var(--border-subtle)] ease-standard active:scale-[0.98] disabled:cursor-not-allowed disabled:border-[var(--border-default)] disabled:bg-[var(--bg-primary)] disabled:text-[var(--text-disabled)] disabled:opacity-100 disabled:hover:bg-[var(--bg-primary)] disabled:active:scale-100`;

export interface EvalsScorecardProps {
  /** The last prompt eval's scores for clarity and structure, linguistic quality, and fairness, or null before it has run. */
  cachedScores?: EvalScoresData | null;
  /** The agent's golden cases. Those that have run count toward the overall score. */
  goldenCases?: GoldenCase[];
  /** True while the prompt eval runs: the header shows Running, and both run buttons are disabled. */
  promptEvalBusy?: boolean;
  /** Called when the reader clicks Evaluate prompt. */
  onRunPromptEval?: () => void;
  /** When true, hides the run buttons, for someone who cannot edit the agent. */
  readOnly?: boolean;
  /** The Run all button beside the Evals header. It runs the golden cases when there are any, else the prompt eval. */
  runAll?: { onClick: () => void; busy: boolean; disabled?: boolean };
  /** When true, disables Evaluate prompt, such as while the system prompt is empty. */
  promptEvalDisabled?: boolean;
}

function scoresToTuple(s: EvalScoresData): [number, number, number] {
  return [s.clarityAndStructure, s.linguisticQuality, s.fairness];
}

/**
 * The Evals card in the agent builder, which scores how well an agent answers:
 * an overall score in a ring, from 0 to 100, and below it the prompt eval's
 * dimension scores. Scores of 80 and up show green, 60 to 79 amber, and below
 * 60 red. Evals are advisory: they never block publishing.
 *
 * The overall score averages whichever evals have run: the prompt eval, which
 * weights its three dimensions, and the golden cases. Click the header to
 * collapse the card to the overall score; it starts collapsed until there is a
 * score to show.
 */
export function EvalsScorecard({
  cachedScores,
  goldenCases = [],
  promptEvalBusy = false,
  onRunPromptEval,
  readOnly = false,
  runAll,
  promptEvalDisabled = false,
}: EvalsScorecardProps) {
  const { t } = useTranslation("common");
  const hasPromptScores = hasMeaningfulEvalScores(cachedScores);
  const hasGoldenScores = hasGoldenSuiteScores(goldenCases);
  const hasOverall = hasOverallEvalScore(cachedScores, goldenCases);
  const [expanded, setExpanded] = useState(() => hasOverall);

  useEffect(() => {
    setExpanded(hasOverall);
  }, [hasOverall]);

  const scoreTuple = hasPromptScores ? scoresToTuple(cachedScores) : null;
  const overallScore = computeOverallEvalScore(cachedScores, goldenCases);
  const anyBusy = promptEvalBusy || (runAll?.busy ?? false);
  const runAllDisabled = (runAll?.disabled ?? false) || runAll?.busy || promptEvalBusy;
  const promptEvalActionDisabled = promptEvalDisabled || promptEvalBusy || (runAll?.busy ?? false);

  const runAllButton =
    !readOnly && runAll ? (
      <Button
        variant="outline"
        size="sm"
        onClick={runAll.onClick}
        disabled={runAllDisabled}
        className={actionBtnClass()}
        aria-label={runAllDisabled ? "Add a system prompt to run evals" : runAll.busy || promptEvalBusy ? "Running evals…" : "Run all evals"}
      >
        {runAll.busy || promptEvalBusy ? (
          <Lucide.Loader2 className="size-3.5 shrink-0 animate-spin" strokeWidth={2} aria-hidden />
        ) : (
          <Lucide.PlayCircle className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
        )}
        {runAll.busy || promptEvalBusy ? t("agent.running", "Running…") : t("agent.runAll", "Run all")}
      </Button>
    ) : null;

  return (
    <div className="flex shrink-0 flex-col overflow-hidden">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-solid border-[var(--border-subtle)] px-4">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse eval scores" : "Expand eval scores"}
          className="inline-flex h-full min-h-0 min-w-0 flex-1 items-center gap-1.5 overflow-hidden text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] rounded-[6px]"
        >
          <Lucide.ChevronRight
            className={`size-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-base ease-standard ${expanded ? "rotate-90" : ""}`}
            strokeWidth={2}
            aria-hidden
          />
          <Lucide.Gauge className="size-4 shrink-0 text-[var(--text-primary)]" strokeWidth={2} aria-hidden />
          <span
            className="shrink-0 text-body font-medium leading-[1.4] text-[var(--text-primary)]"
          >
            {t("agent.evals", "Evals")}
          </span>
          <span className="shrink-0 rounded-md border border-solid border-[var(--accent-yellow-tint)] bg-[var(--accent-yellow-tint)] px-1.5 py-0.5 text-caption font-medium leading-tight text-[var(--accent-dark-yellow)]">
            {t("agent.advisory", "Advisory")}
          </span>
          {!expanded && hasOverall && overallScore != null ? (
            <Tooltip label={t("agent.overallScore", "Overall score")}>
              <span
                className="ml-1 inline-flex shrink-0 items-center rounded-md shadow-elevation-0 bg-[var(--bg-tertiary)] px-[8px] py-[4px] text-small font-semibold tabular-nums leading-none text-[var(--text-primary)]"
              >
                {overallScore}
              </span>
            </Tooltip>
          ) : null}
          {anyBusy ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--accent-orange-tint)] px-1.5 py-0.5 text-caption font-medium leading-none text-[var(--accent-orange)]">
              <Lucide.Loader2 className="size-3 shrink-0 animate-spin" strokeWidth={2} aria-hidden />
              {t("agent.runningLabel", "Running")}
            </span>
          ) : null}
        </button>

        {runAllButton ? <span className="flex shrink-0 items-center self-stretch">{runAllButton}</span> : null}
      </div>

      {expanded ? (
        <div className="px-4 pb-4 pt-3">
          <Card padding="md" className="mb-4 flex shrink-0 items-center gap-4 rounded-[12px] border-[var(--border-subtle)]">
            {hasOverall && overallScore != null ? (
              <OverallScoreRing score={overallScore} />
            ) : (
              <div className="relative flex shrink-0 items-center justify-center" style={{ width: 80, height: 80 }}>
                <svg width={80} height={80} viewBox="0 0 80 80" className="-rotate-90" aria-hidden>
                  <circle cx={40} cy={40} r={28} fill="none" stroke="var(--border-subtle)" strokeWidth={6} />
                </svg>
                <span className="pointer-events-none absolute text-[18px] font-medium leading-none text-[var(--text-disabled)]">-</span>
              </div>
            )}

            <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <p
                  className="text-paragraph font-semibold leading-tight text-[var(--text-primary)]"
                >
                  {t("agent.overallScore", "Overall score")}
                </p>
                <p className="text-small leading-[1.4] text-[var(--text-secondary)]">
                  {hasOverall
                    ? hasPromptScores && hasGoldenScores
                      ? t("agent.overallScoreDescBoth", "Average of prompt eval and golden-case scores.")
                      : hasPromptScores
                        ? t("agent.overallScoreDescPrompt", "Weighted average across clarity, linguistic quality, and fairness.")
                        : t("agent.overallScoreDescGolden", "Average score across run golden cases.")
                    : t("agent.overallScoreDescEmpty", "Run prompt eval or golden cases to generate scores.")}
                </p>
                <p
                  className="text-small leading-[1.4] text-[var(--text-muted)]"
                >
                  {t("agent.evalsAdvisory", "Evals are advisory - they do not block publishing.")}
                </p>
              </div>

              {!readOnly ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (promptEvalActionDisabled) return;
                    onRunPromptEval?.();
                  }}
                  disabled={promptEvalActionDisabled}
                  className={actionBtnClass("min-w-[8.75rem]")}
                  aria-label={
                    promptEvalDisabled
                      ? "Add a system prompt to evaluate"
                      : promptEvalBusy
                        ? "Running prompt eval…"
                        : "Run prompt eval"
                  }
                >
                  {promptEvalBusy ? (
                    <Lucide.Loader2 className="size-3.5 shrink-0 animate-spin" strokeWidth={2} aria-hidden />
                  ) : (
                    <Lucide.Play className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
                  )}
                  {promptEvalBusy ? t("agent.running", "Running…") : t("agent.evaluatePrompt", "Evaluate prompt")}
                </Button>
              ) : null}
            </div>
          </Card>

          {hasPromptScores && scoreTuple ? (
            <div className="shrink-0">
              <p
                id="evals-scorecard-dim-scores-heading"
                className="mb-2 text-small font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
              >
                {t("agent.dimensionScores", "Dimension scores")}
              </p>
              <AgentEvalScoresCluster scores={scoreTuple} labelledBy="evals-scorecard-dim-scores-heading" />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
