import { useState, useCallback, useEffect, useRef, type ReactNode } from "react";
import type { FetcherWithComponents } from "react-router";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";
import { ScrollFade } from "~/components/scroll-fade";
import {
  evalScoreChipClasses,
  fsmAlignmentScoreChipStyle,
} from "~/utils/echo-fsm-colors";
import {
  parseStoredGoldenCases,
  type GoldenCase,
  type GoldenCaseResult,
} from "~/utils/golden-cases";
import { Button } from "~/components/ui/atoms/button";
import { Badge } from "~/components/ui/atoms/badge";
import { Card } from "~/components/ui/molecules/card";
import { EmptyState } from "~/components/ui/molecules/empty-state";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export type { GoldenCase, GoldenCaseResult } from "~/utils/golden-cases";

export type GoldenEvalFetcherData =
  | {
      ok: true;
      intent: "startEval";
      runGolden: boolean;
      /** "running" = the worker hasn't finished; goldenCases still hold pre-run values. */
      evalStatus: string | null;
      goldenCases: Record<string, unknown>[] | null;
    }
  | { ok: false; error: string };

/** Echo alignment score — computed from draft-version anchor embeddings. */
export const GOLDEN_CASE_ALIGNMENT_SCORE_DEFS = [
  { key: "alignment" as const, label: "Alignment", abbrev: "Align" },
] as const;

/** Question-level axes — always scored. */
export const GOLDEN_CASE_QUESTION_SCORE_DEFS = [
  { key: "coherence" as const, label: "eval.coherence", abbrev: "Coh" },
  { key: "relevance" as const, label: "eval.relevance", abbrev: "Rel" },
  { key: "objectivity" as const, label: "eval.objectivity", abbrev: "Obj" },
  { key: "clarity" as const, label: "eval.clarity", abbrev: "Clr" },
  { key: "conciseness" as const, label: "eval.conciseness", abbrev: "Con" },
];

/** Answer-level axis — only scored when a reference answer is provided. */
export const GOLDEN_CASE_ANSWER_SCORE_DEF = {
  key: "accuracy" as const, label: "eval.accuracy", abbrev: "Acc",
};

// ── Score chips ────────────────────────────────────────────────────────────────

const SCORE_CHIP_BASE =
  "inline-flex items-center gap-1 rounded-full border border-solid px-2 py-0.5 text-[11px] font-medium leading-none tabular-nums";

function EvalScoreChip({ label, score }: { label: string; score: number }) {
  const { text, bg, border } = evalScoreChipClasses(score);
  return (
    <Tooltip label={`${label}: ${score}%`}>
      <span className={`${SCORE_CHIP_BASE} ${bg} ${border} ${text}`}>
        {label} {score}%
      </span>
    </Tooltip>
  );
}

function AlignmentScoreChip({
  label,
  score,
  onGoToAlignment,
}: {
  label: string;
  score: number;
  onGoToAlignment?: () => void;
}) {
  const { t } = useTranslation("common");
  const fsmStyle = fsmAlignmentScoreChipStyle(score);
  const title = t("agent.scoreSetInAnchors", "{{label}}: {{score}}% - set in Alignment anchors", { label, score });
  const className = `${SCORE_CHIP_BASE} ${
    onGoToAlignment
      ? "cursor-pointer transition-[filter] duration-fast ease-out hover:brightness-95 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      : ""
  }`;

  if (onGoToAlignment) {
    return (
      <Tooltip label={t("agent.setInAlignmentAnchors", "Set in Alignment anchors")}>
        <button
          type="button"
          onClick={onGoToAlignment}
          className={className}
          style={fsmStyle}
          aria-label={title}
        >
          {label} {score}%
        </button>
      </Tooltip>
    );
  }

  return (
    <Tooltip label={title}>
      <span className={className} style={fsmStyle}>
        {label} {score}%
      </span>
    </Tooltip>
  );
}

function GoldenCaseScoreChips({
  result,
  abbrev = false,
  onGoToAlignment,
}: {
  result: Partial<GoldenCaseResult>;
  abbrev?: boolean;
  onGoToAlignment?: () => void;
}) {
  const { t } = useTranslation("common");
  return (
    <>
      {GOLDEN_CASE_ALIGNMENT_SCORE_DEFS.map((d) =>
        typeof result[d.key] === "number" ? (
          <AlignmentScoreChip
            key={d.key}
            label={abbrev ? d.abbrev : t(d.label)}
            score={result[d.key]!}
            onGoToAlignment={onGoToAlignment}
          />
        ) : null,
      )}
      {GOLDEN_CASE_QUESTION_SCORE_DEFS.map((d) =>
        typeof result[d.key] === "number" ? (
          <EvalScoreChip key={d.key} label={abbrev ? d.abbrev : t(d.label)} score={result[d.key]!} />
        ) : null,
      )}
      {typeof result.accuracy === "number" ? (
        <EvalScoreChip
          label={abbrev ? GOLDEN_CASE_ANSWER_SCORE_DEF.abbrev : t(GOLDEN_CASE_ANSWER_SCORE_DEF.label)}
          score={result.accuracy}
        />
      ) : null}
    </>
  );
}

function hasGoldenCaseScores(result: Partial<GoldenCaseResult>): boolean {
  return (
    GOLDEN_CASE_ALIGNMENT_SCORE_DEFS.some((d) => typeof result[d.key] === "number") ||
    GOLDEN_CASE_QUESTION_SCORE_DEFS.some((d) => typeof result[d.key] === "number") ||
    typeof result.accuracy === "number"
  );
}

function averageGoldenScores(results: GoldenCaseResult[]): Omit<GoldenCaseResult, "agentResponse"> | null {
  const scored = results.filter(hasGoldenCaseScores);
  if (scored.length === 0) return null;

  const average = (values: number[]) =>
    values.length > 0 ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : undefined;

  const aggregate: Omit<GoldenCaseResult, "agentResponse"> = {};
  for (const def of [...GOLDEN_CASE_ALIGNMENT_SCORE_DEFS, ...GOLDEN_CASE_QUESTION_SCORE_DEFS]) {
    const values = scored
      .map((result) => result[def.key])
      .filter((value): value is number => typeof value === "number");
    const mean = average(values);
    if (mean != null) aggregate[def.key] = mean;
  }
  const accuracyValues = scored
    .map((result) => result.accuracy)
    .filter((value): value is number => typeof value === "number");
  const accuracyMean = average(accuracyValues);
  if (accuracyMean != null) aggregate.accuracy = accuracyMean;

  return Object.keys(aggregate).length > 0 ? aggregate : null;
}

// ── Sub-components ─────────────────────────────────────────────────────────────

/** Side-by-side comparison of agent response vs reference answer with score chips. */
function SideBySideCompare({
  referenceAnswer,
  agentResponse,
  result,
  onGoToAlignment,
}: {
  referenceAnswer: string;
  agentResponse: string;
  result: GoldenCaseResult;
  onGoToAlignment?: () => void;
}) {
  const { t } = useTranslation("common");
  return (
    <div className="mt-2 flex min-h-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {hasGoldenCaseScores(result) ? (
          <GoldenCaseScoreChips result={result} onGoToAlignment={onGoToAlignment} />
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <p
            className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
          >
            {t("agent.referenceAnswer", "Reference answer")}
          </p>
          <Card padding="none" className="min-h-[72px] rounded-[10px] border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-2.5 text-small leading-[1.5] text-[var(--text-primary)]">
            {referenceAnswer}
          </Card>
        </div>
        <div className="flex flex-col gap-1">
          <p
            className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
          >
            {t("agent.agentResponse", "Agent response")}
          </p>
          <Card padding="none" className="min-h-[72px] rounded-[10px] border-[var(--border-subtle)] bg-[var(--bg-primary)] p-2.5 text-small leading-[1.5] text-[var(--text-primary)] whitespace-pre-wrap">
            {agentResponse}
          </Card>
        </div>
      </div>
    </div>
  );
}

/** A single golden-case row with optional run results. */
function GoldenCaseRow({
  goldenCase,
  expanded,
  onToggleExpanded,
  onReferenceChange,
  onPromptChange,
  onRunCase,
  onDeleteCase,
  goldenRunBusy,
  onGoToAlignment,
  readOnly = false,
}: {
  goldenCase: GoldenCase;
  expanded: boolean;
  onToggleExpanded: (id: string) => void;
  onReferenceChange: (id: string, value: string) => void;
  onPromptChange: (id: string, value: string) => void;
  onRunCase: (id: string) => void;
  onDeleteCase: (id: string) => void;
  goldenRunBusy: boolean;
  onGoToAlignment?: () => void;
  readOnly?: boolean;
}) {
  const { t } = useTranslation("common");
  const { id, prompt, referenceAnswer, needsReference, result, running } = goldenCase;
  const hasResult = result != null;
  const canRun = !readOnly && prompt.trim().length > 0 && !goldenRunBusy && !running;

  return (
    <div className="overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] shadow-[0px_2px_6px_0px_rgba(0,0,0,0.04)]">
      {/* Row header */}
      <div className="flex min-h-[48px] items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => onToggleExpanded(id)}
          className="flex min-w-0 flex-1 items-start gap-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-orange)] focus-visible:ring-inset rounded-[6px]"
          aria-expanded={expanded}
          aria-label={`${expanded ? "Collapse" : "Expand"} golden case`}
        >
          <Lucide.ChevronRight
            className={`mt-0.5 size-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-base ease-standard ${expanded ? "rotate-90" : ""}`}
            strokeWidth={2}
            aria-hidden
          />
          <span
            className={`min-w-0 flex-1 truncate text-small font-medium leading-snug ${
              prompt.trim() ? "text-[var(--text-primary)]" : "italic text-[var(--text-disabled)]"
            }`}
          >
            {prompt.trim() || t("agent.untitledCase", "Untitled case: add a question")}
          </span>
        </button>

        {hasResult && !expanded ? (
          <div className="flex shrink-0 flex-wrap items-center gap-1">
            {hasGoldenCaseScores(result) ? (
              <GoldenCaseScoreChips result={result} abbrev onGoToAlignment={onGoToAlignment} />
            ) : null}
          </div>
        ) : null}

        {!readOnly ? (
          <>
            <Tooltip label={running ? t("agent.running", "Running…") : t("agent.runCase", "Run case")}>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onRunCase(id)}
                disabled={!canRun}
                className="h-auto shrink-0 gap-1 rounded-[8px] border-[var(--border-subtle)] px-2 py-1 text-[11px] leading-none disabled:cursor-not-allowed disabled:border-[var(--border-default)] disabled:bg-[var(--bg-primary)] disabled:text-[var(--text-disabled)] disabled:opacity-100 disabled:hover:bg-[var(--bg-primary)]"
                aria-label={running ? t("agent.runningCase", "Running case…") : t("agent.runCase", "Run case")}
              >
                {running ? (
                  <Lucide.Loader2 className="size-3 shrink-0 animate-spin" strokeWidth={2} aria-hidden />
                ) : (
                  <Lucide.Play className="size-3 shrink-0" strokeWidth={2} aria-hidden />
                )}
                {t("common.run", "Run")}
              </Button>
            </Tooltip>
            <Tooltip label={t("agent.deleteCase", "Delete case")}>
              <Button
                variant="outline"
                size="icon"
                onClick={() => onDeleteCase(id)}
                className="size-7 shrink-0 rounded-[8px] border-[var(--border-subtle)] text-[var(--text-disabled)] transition-[color,background-color,border-color] duration-fast ease-out hover:border-[var(--accent-red-tint)] hover:bg-[var(--accent-red-tint)] hover:text-[var(--accent-red)]"
                aria-label={t("agent.deleteGoldenCase", "Delete golden case")}
              >
                <Lucide.Trash2 className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
              </Button>
            </Tooltip>
          </>
        ) : null}
      </div>

      {/* Expanded details: editable question + reference answer + result */}
      {expanded ? (
        <div className="border-t border-solid border-[var(--border-subtle)] px-3 pb-3 pt-2">
          {/* Editable question (so manually-added cases can be authored end-to-end) */}
          <div className="mb-2 flex flex-col gap-1">
            <p
              className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
            >
              {t("agent.question", "Question")}
            </p>
            <input
              type="text"
              value={prompt}
              onChange={(e) => onPromptChange(id, e.target.value)}
              readOnly={readOnly}
              spellCheck
              placeholder={t("agent.questionPlaceholder", "What should we ask the agent…")}
              className="w-full rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-2.5 text-small leading-[1.5] text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] hover:border-[var(--border-default)] focus:border-[var(--border-default)] focus:outline-none"
              aria-label={t("agent.question", "Question")}
            />
          </div>
          <div className="mb-2 flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <p
                className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
              >
                {t("agent.referenceAnswer", "Reference answer")}
              </p>
              {needsReference ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-solid border-[var(--accent-yellow-tint)] bg-[var(--accent-yellow-tint)] px-2 py-0.5 text-caption font-semibold leading-none text-[var(--accent-dark-yellow)]">
                  <Lucide.Pencil className="size-2.5 shrink-0" strokeWidth={2.5} aria-hidden />
                  {t("agent.needsReference", "Needs reference")}
                </span>
              ) : null}
            </div>
            {needsReference ? (
              <p className="text-[11px] leading-[1.4] text-[var(--text-secondary)]">
                {t("agent.needsReferenceHint", "You haven't authored the ground-truth yet. Type the reference answer this case should be scored against. (Golden cases are user-provided, never taken from the agent.)")}
              </p>
            ) : null}
            <textarea
              value={referenceAnswer}
              onChange={(e) => onReferenceChange(id, e.target.value)}
              readOnly={readOnly}
              rows={3}
              spellCheck
              placeholder={t("agent.referenceAnswerPlaceholder", "Author the expected reference answer…")}
              className="min-h-[72px] w-full resize-y rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-2.5 text-small leading-[1.5] text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] hover:border-[var(--border-default)] focus:border-[var(--border-default)] focus:outline-none"
              aria-label="Reference answer"
            />
          </div>
          {hasResult ? (
            <SideBySideCompare
              referenceAnswer={referenceAnswer}
              agentResponse={result.agentResponse}
              result={result}
              onGoToAlignment={onGoToAlignment}
            />
          ) : (
            <p className="text-small italic text-[var(--text-disabled)]">
              {t("agent.notRunYet", "Not run yet. Use Run on this row or Run all above.")}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

// ── AlignmentGoldenTester (canvas) ────────────────────────────────────────────

export interface AlignmentGoldenTesterProps {
  draftId?: string | null;
  versionId?: string | null;
  initialCases?: GoldenCase[];
  /** Notifies parent of the latest case list (e.g. for draft commit). */
  onCasesChange?: (cases: GoldenCase[]) => void;
  evalFetcher?: Pick<FetcherWithComponents<GoldenEvalFetcherData>, "submit" | "state" | "data">;
  /** The active-model name for the read-only chip. Defaults to "GPT-5.2". */
  modelName?: string;
  /** Provider icon rendered next to the model name in the chip. */
  modelIcon?: ReactNode;
  /** Called when the user clicks the model chip — navigates to Basic Info. */
  onGoToBasicInfo?: () => void;
  /** Called when the user clicks an Alignment score chip — navigates to Alignment anchors. */
  onGoToAlignment?: () => void;
  /** Read-only snapshot (earlier draft version) — hides add/run controls. */
  readOnly?: boolean;
}

export function AlignmentGoldenTester({
  draftId,
  versionId,
  initialCases = [],
  onCasesChange,
  evalFetcher,
  modelName = "GPT-5.2",
  modelIcon,
  onGoToBasicInfo,
  onGoToAlignment,
  readOnly = false,
}: AlignmentGoldenTesterProps) {
  const { t } = useTranslation("common");
  const [cases, setCases] = useState<GoldenCase[]>(initialCases);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [runAllBusy, setRunAllBusy] = useState(false);
  const [runAllAggregate, setRunAllAggregate] = useState<Omit<GoldenCaseResult, "agentResponse"> | null>(null);
  const [pendingGoldenRunIds, setPendingGoldenRunIds] = useState<string[]>([]);

  useEffect(() => {
    setCases(initialCases);
    const withResults = initialCases
      .map((c) => c.result)
      .filter((result): result is GoldenCaseResult => result != null && hasGoldenCaseScores(result));
    setRunAllAggregate(withResults.length > 0 ? averageGoldenScores(withResults) : null);
  }, [initialCases, draftId, versionId]);

  useEffect(() => {
    onCasesChange?.(cases);
  }, [cases, onCasesChange]);

  const goldenFetcherBusy = evalFetcher != null && evalFetcher.state !== "idle";
  const goldenRunBusy = runAllBusy || goldenFetcherBusy;

  // When the parent triggers a golden eval (Run All from scorecard), this component
  // didn't call submitGoldenEval so per-case `running` flags are unset. Detect the
  // external submission and mark all cases running so spinners appear.
  const prevFetcherBusyRef = useRef(false);
  useEffect(() => {
    const busy = goldenFetcherBusy;
    const wasBusy = prevFetcherBusyRef.current;
    prevFetcherBusyRef.current = busy;
    if (busy && !wasBusy && pendingGoldenRunIds.length === 0) {
      setCases((prev) => prev.map((c) => (c.prompt.trim() ? { ...c, running: true } : c)));
      setRunAllBusy(true);
    }
  }, [goldenFetcherBusy, pendingGoldenRunIds.length]);

  const submitGoldenEval = useCallback(
    (caseIds: string[]) => {
      if (!draftId || !versionId || !evalFetcher) return;
      const withPrompt = cases.filter((c) => c.prompt.trim());
      if (withPrompt.length === 0) return;

      const runIds =
        caseIds.length > 0 ? caseIds.filter((id) => withPrompt.some((c) => c.id === id)) : withPrompt.map((c) => c.id);
      if (runIds.length === 0) return;

      setPendingGoldenRunIds(runIds);
      setRunAllBusy(caseIds.length === 0);
      setCases((prev) =>
        prev.map((c) => (runIds.includes(c.id) ? { ...c, running: true } : c)),
      );

      const fd = new FormData();
      fd.set("intent", "startEval");
      fd.set("runGolden", "true");
      fd.set("draftId", draftId);
      fd.set("versionId", versionId);
      if (caseIds.length > 0) {
        fd.set("goldenCaseIds", JSON.stringify(runIds));
      }
      evalFetcher.submit(fd, { method: "POST" });
    },
    [cases, draftId, versionId, evalFetcher],
  );

  const runSingleCase = useCallback(
    (caseId: string) => {
      submitGoldenEval([caseId]);
    },
    [submitGoldenEval],
  );

  useEffect(() => {
    const data = evalFetcher?.data;
    if (!data) return;

    // The eval runs on the Celery worker; the route polls until it lands. Hold the
    // per-case spinners until then instead of clearing them with pre-run data.
    if (data.ok && data.intent === "startEval" && data.evalStatus === "running") return;

    if (data.ok && data.intent === "startEval" && data.runGolden) {
      const parsed = parseStoredGoldenCases(data.goldenCases);
      const byId = new Map(parsed.map((row) => [row.id, row.result]));
      setCases((prev) =>
        prev.map((c) => {
          const result = byId.get(c.id);
          if (!result) return { ...c, running: false };
          return { ...c, running: false, result };
        }),
      );
      const results = parsed
        .map((row) => row.result)
        .filter((result): result is GoldenCaseResult => result != null && hasGoldenCaseScores(result));
      setRunAllAggregate(results.length > 0 ? averageGoldenScores(results) : null);
      setPendingGoldenRunIds([]);
      setRunAllBusy(false);
      return;
    }

    if (!data.ok) {
      setCases((prev) => prev.map((c) => ({ ...c, running: false })));
      setPendingGoldenRunIds([]);
      setRunAllBusy(false);
    }
  }, [evalFetcher?.data, pendingGoldenRunIds.length, runAllBusy]);

  const updateReferenceAnswer = useCallback((id: string, value: string) => {
    setCases((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, referenceAnswer: value, needsReference: value.trim().length === 0 } : c,
      ),
    );
  }, []);

  const updatePrompt = useCallback((id: string, value: string) => {
    setCases((prev) => prev.map((c) => (c.id === id ? { ...c, prompt: value } : c)));
  }, []);

  const addCase = useCallback(() => {
    const newCase: GoldenCase = {
      id: `gc-manual-${Date.now()}`,
      prompt: "",
      referenceAnswer: "",
      needsReference: true,
    };
    setCases((prev) => [...prev, newCase]);
    setExpandedId(newCase.id);
  }, []);

  const toggleExpanded = useCallback((id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  }, []);

  const deleteCase = useCallback((id: string) => {
    setCases((prev) => {
      const next = prev.filter((c) => c.id !== id);
      const withResults = next
        .map((c) => c.result)
        .filter((result): result is GoldenCaseResult => result != null && hasGoldenCaseScores(result));
      setRunAllAggregate(withResults.length > 0 ? averageGoldenScores(withResults) : null);
      return next;
    });
    setExpandedId((prev) => (prev === id ? null : prev));
  }, []);

  const isEmpty = cases.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-4 pt-3">
      {/* Canvas header */}
      <div className="mb-3 flex h-12 shrink-0 items-center justify-between gap-2">
        <div className="flex h-full min-w-0 items-center gap-1.5 overflow-hidden">
          {/*
            A gem, not a target. "Golden" is about the cases being the trusted
            reference to measure against, and a bullseye was saying "goal",
            which is the one thing a golden case is not - it is the yardstick,
            not the thing being aimed at.
          */}
          <Lucide.Gem className="size-4 shrink-0 text-[var(--text-primary)]" strokeWidth={2} aria-hidden />
          <span
            className="shrink-0 text-body font-medium leading-[1.4] text-[var(--text-primary)]"
          >
            {t("agent.goldenCases", "Golden cases")}
          </span>
          {cases.length > 0 ? (
            <Badge variant="neutral" size="sm" className="shrink-0 border-0 bg-[var(--bg-tertiary)] px-2 text-[var(--text-secondary)]">
              {cases.length}
            </Badge>
          ) : null}
        </div>

        <div className="flex h-full shrink-0 items-center gap-2">
          {/* Active-model chip: navigates to Basic Info when clicked. */}
          <Tooltip label={t("agent.setInBasicInfo", "Set in Basic Info")}>
            <Button
              variant="outline"
              size="sm"
              onClick={onGoToBasicInfo}
              className="h-8 max-w-[12rem] gap-1.5 overflow-hidden rounded-full border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 text-small leading-none ease-out hover:border-[var(--border-default)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
              aria-label={`${t("agent.model", "Model")}: ${modelName} - ${t("agent.setInBasicInfo", "Set in Basic Info")}`}
            >
              {modelIcon}
              <span className="truncate">{modelName}</span>
            </Button>
          </Tooltip>

          {/* Add manual case (B1) — primary */}
          {!readOnly ? (
            <Tooltip label={t("agent.addGoldenCaseManually", "Add a golden case to author manually")}>
              <Button
                variant="primary"
                size="sm"
                onClick={addCase}
                className="h-8 min-w-[6.5rem] shrink-0 gap-1.5 rounded-[8px] border border-solid border-[var(--accent-orange)] bg-[var(--accent-orange)] px-3 text-small leading-none transition-[filter,transform] ease-out hover:bg-[var(--accent-orange)] hover:brightness-110 active:scale-[0.98]"
              >
                <Lucide.Plus className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden />
                {t("agent.addCase", "Add case")}
              </Button>
            </Tooltip>
          ) : null}
        </div>
      </div>

      {/* Aggregate run-all result banner */}
      {runAllAggregate != null ? (
        <Card padding="none" className="mb-2 shrink-0 flex flex-wrap items-center gap-2 rounded-[10px] border-[var(--border-subtle)] px-3 py-2">
          <Lucide.BarChart2 className="size-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
          <span className="text-small font-medium text-[var(--text-secondary)]">{t("agent.suiteAverage", "Suite average")}</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <GoldenCaseScoreChips result={runAllAggregate} onGoToAlignment={onGoToAlignment} />
          </div>
          <span className="text-[11px] text-[var(--text-disabled)]">{t("agent.advisoryFeedsPromptEvals", "(advisory; feeds prompt evals)")}</span>
        </Card>
      ) : null}

      {/* Case list (scrollable) or empty state */}
      {isEmpty ? (
        <EmptyState
          className="min-h-0 flex-1 py-10"
          icon={<Lucide.ListChecks strokeWidth={1.75} />}
          title={t("agent.noGoldenCases", "No golden cases yet")}
          description={
            readOnly ? (
              t("agent.noGoldenCasesReadOnly", "This version has no golden cases saved yet.")
            ) : (
              <>
                {t("agent.goldenCasesHint", "Golden cases are your ground truth. Ask Agent Builder on the Evals tab, then")}{" "}
                <span className="font-medium text-[var(--text-primary)]">{t("agent.autoApply", "Auto apply")}</span>{" "}
                {t("agent.goldenCasesHintSuffix", "the suggested cases (question + expected answer).")}
              </>
            )
          }
          actions={
            readOnly ? null : (
              <Button
                variant="primary"
                size="sm"
                onClick={addCase}
                className="h-auto gap-1.5 rounded-[8px] border border-solid border-[var(--accent-orange)] bg-[var(--accent-orange)] px-3 py-1.5 text-small leading-none transition-[filter,transform] ease-out hover:bg-[var(--accent-orange)] hover:brightness-110 active:scale-[0.98]"
              >
                <Lucide.Plus className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden />
                {t("agent.addCase", "Add case")}
              </Button>
            )
          }
        />
      ) : (
        <ScrollFade className="min-h-0 flex-1 overflow-y-auto">
          <div className="space-y-2 pb-1 pr-1">
            {cases.map((c) => (
              <GoldenCaseRow
                key={c.id}
                goldenCase={c}
                expanded={expandedId === c.id}
                onToggleExpanded={toggleExpanded}
                onReferenceChange={updateReferenceAnswer}
                onPromptChange={updatePrompt}
                onRunCase={runSingleCase}
                onDeleteCase={deleteCase}
                goldenRunBusy={goldenRunBusy}
                onGoToAlignment={onGoToAlignment}
                readOnly={readOnly}
              />
            ))}
          </div>
        </ScrollFade>
      )}
    </div>
  );
}

