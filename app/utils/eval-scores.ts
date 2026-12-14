import type { GoldenCase, GoldenCaseResult } from "~/utils/golden-cases";

export type EvalScoresData = {
  clarityAndStructure: number;
  linguisticQuality: number;
  fairness: number;
};

const GOLDEN_SUITE_SCORE_KEYS = [
  "alignment",
  "coherence",
  "relevance",
  "objectivity",
  "clarity",
  "conciseness",
  "accuracy",
] as const satisfies readonly (keyof GoldenCaseResult)[];

function goldenResultScoreValues(result: Partial<GoldenCaseResult>): number[] {
  return GOLDEN_SUITE_SCORE_KEYS.map((key) => result[key]).filter(
    (value): value is number => typeof value === "number",
  );
}

function readScoreValue(source: Record<string, unknown>, keys: string[]): number {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return 0;
}

/** True when at least one prompt dimension has a non-zero score. */
export function hasMeaningfulEvalScores(
  scores: EvalScoresData | null | undefined,
): scores is EvalScoresData {
  if (!scores) return false;
  return scores.clarityAndStructure > 0 || scores.linguisticQuality > 0 || scores.fairness > 0;
}

/** Parse persisted eval_scores from the DB; returns null when missing or all zero/empty. */
export function parseEvalScoresFromDb(raw: unknown): EvalScoresData | null {
  if (raw == null || typeof raw !== "object") return null;

  const record = raw as Record<string, unknown>;
  const scores: EvalScoresData = {
    clarityAndStructure: readScoreValue(record, [
      "clarityAndStructure",
      "clarity_and_structure",
      "clarity_structure",
    ]),
    linguisticQuality: readScoreValue(record, ["linguisticQuality", "linguistic_quality"]),
    fairness: readScoreValue(record, ["fairness"]),
  };

  return hasMeaningfulEvalScores(scores) ? scores : null;
}

/** Weighted overall score from the three prompt-eval dimensions (matches EvalsScorecard). */
const EVAL_COMPOSITE_WEIGHTS: [number, number, number] = [0.35, 0.35, 0.3];

export function computeEvalComposite(scores: EvalScoresData): number {
  const tuple = [scores.clarityAndStructure, scores.linguisticQuality, scores.fairness];
  const sum = EVAL_COMPOSITE_WEIGHTS.reduce((acc, weight, index) => acc + weight * tuple[index], 0);
  return Math.round(sum);
}

/** True when at least one golden case has run scores. */
export function hasGoldenSuiteScores(cases: GoldenCase[] | null | undefined): boolean {
  if (!cases?.length) return false;
  return cases.some((c) => goldenResultScoreValues(c.result ?? {}).length > 0);
}

/** Mean per-case score (average of that case's dimensions), then averaged across cases. */
export function computeGoldenSuiteScore(cases: GoldenCase[] | null | undefined): number | null {
  if (!cases?.length) return null;

  const caseAverages = cases
    .map((c) => c.result)
    .filter((result): result is GoldenCaseResult => result != null)
    .map((result) => {
      const values = goldenResultScoreValues(result);
      if (values.length === 0) return null;
      return values.reduce((sum, value) => sum + value, 0) / values.length;
    })
    .filter((value): value is number => value != null);

  if (caseAverages.length === 0) return null;
  return Math.round(caseAverages.reduce((sum, value) => sum + value, 0) / caseAverages.length);
}

/** Combined prompt-eval and golden-suite score when both exist; otherwise whichever is available. */
export function computeOverallEvalScore(
  promptScores: EvalScoresData | null | undefined,
  goldenCases: GoldenCase[] | null | undefined,
): number | null {
  const promptScore = hasMeaningfulEvalScores(promptScores) ? computeEvalComposite(promptScores) : null;
  const goldenScore = computeGoldenSuiteScore(goldenCases);

  if (promptScore != null && goldenScore != null) {
    return Math.round((promptScore + goldenScore) / 2);
  }
  return promptScore ?? goldenScore;
}

export function hasOverallEvalScore(
  promptScores: EvalScoresData | null | undefined,
  goldenCases: GoldenCase[] | null | undefined,
): boolean {
  return hasMeaningfulEvalScores(promptScores) || hasGoldenSuiteScores(goldenCases);
}
