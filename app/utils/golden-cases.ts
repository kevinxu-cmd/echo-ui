export type GoldenCaseResult = {
  agentResponse: string;
  /** Echo alignment composite score (0–100). */
  alignment?: number;
  userAlignment?: number;
  llmAlignment?: number;
  coherence?: number;
  relevance?: number;
  objectivity?: number;
  clarity?: number;
  conciseness?: number;
  /** Only meaningful when a reference answer is paired with the question. */
  accuracy?: number | null;
};

export type GoldenCase = {
  id: string;
  prompt: string;
  referenceAnswer: string;
  /**
   * When true, the user has not authored a ground-truth referenceAnswer yet (it is still empty).
   * Golden cases are user-provided ground truth, so a case is never pre-filled from the agent's
   * own response. Renders a "Needs reference" badge as a reminder to author the real ground-truth
   * before running scores against it.
   */
  needsReference?: boolean;
  /** Last run result; absent if the case has never been run. */
  result?: GoldenCaseResult;
  /** Running spinner state. */
  running?: boolean;
};

export type StoredGoldenCase = {
  id: string;
  prompt: string;
  reference_answer?: string;
  agent_response?: string | null;
  scores?: Record<string, unknown> | null;
};

export type GoldenCaseSaveInput = {
  id: string;
  prompt: string;
  referenceAnswer?: string;
};

function readScore(
  raw: Record<string, unknown>,
  keys: string[],
  { allowZero = false }: { allowZero?: boolean } = {},
): number | undefined {
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      if (allowZero || value > 0) return value;
    }
  }
  return undefined;
}

/** Parse score fields from an API or DB record. */
export function parseGoldenScoresFromRecord(
  raw: Record<string, unknown> | null | undefined,
): Partial<Omit<GoldenCaseResult, "agentResponse">> {
  if (!raw) return {};
  const scores: Partial<Omit<GoldenCaseResult, "agentResponse">> = {};
  const alignment = readScore(raw, ["alignment", "alignment_score"], { allowZero: true });
  const userAlignment = readScore(raw, ["userAlignment", "user_alignment", "user_alignment_score"], {
    allowZero: true,
  });
  const llmAlignment = readScore(raw, ["llmAlignment", "llm_alignment", "llm_alignment_score"], {
    allowZero: true,
  });
  const coherence = readScore(raw, ["coherence"]);
  const relevance = readScore(raw, ["relevance"]);
  const objectivity = readScore(raw, ["objectivity"]);
  const clarity = readScore(raw, ["clarity"]);
  const conciseness = readScore(raw, ["conciseness"]);
  const accuracy = readScore(raw, ["accuracy"]);
  if (alignment != null) scores.alignment = alignment;
  if (userAlignment != null) scores.userAlignment = userAlignment;
  if (llmAlignment != null) scores.llmAlignment = llmAlignment;
  if (coherence != null) scores.coherence = coherence;
  if (relevance != null) scores.relevance = relevance;
  if (objectivity != null) scores.objectivity = objectivity;
  if (clarity != null) scores.clarity = clarity;
  if (conciseness != null) scores.conciseness = conciseness;
  if (accuracy != null) scores.accuracy = accuracy;
  return scores;
}

/** Parse persisted golden cases from a draft version row. */
export function parseStoredGoldenCases(raw: unknown): GoldenCase[] {
  if (!Array.isArray(raw)) return [];
  const cases: GoldenCase[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as StoredGoldenCase;
    if (typeof record.id !== "string" || typeof record.prompt !== "string") continue;
    const referenceAnswer = typeof record.reference_answer === "string" ? record.reference_answer : "";
    const agentResponse =
      typeof record.agent_response === "string" ? record.agent_response : undefined;
    cases.push({
      id: record.id,
      prompt: record.prompt,
      referenceAnswer,
      needsReference: referenceAnswer.trim().length === 0,
      result: agentResponse
        ? {
            agentResponse,
            ...parseGoldenScoresFromRecord(record.scores ?? null),
          }
        : undefined,
    });
  }
  return cases;
}

/** Serialize UI golden cases for save/run API bodies. */
export function serializeGoldenCasesForApi(cases: GoldenCase[]): GoldenCaseSaveInput[] {
  return cases.map((c) => ({
    id: c.id,
    prompt: c.prompt,
    referenceAnswer: c.referenceAnswer,
  }));
}

/** Map stored golden cases to the commit-version API shape. */
export function serializeGoldenCasesForCommit(cases: GoldenCase[]): StoredGoldenCase[] {
  return cases.map((c) => {
    const entry: StoredGoldenCase = {
      id: c.id,
      prompt: c.prompt,
      reference_answer: c.referenceAnswer,
    };
    if (c.result?.agentResponse) {
      const { agentResponse, ...scoreFields } = c.result;
      entry.agent_response = agentResponse;
      const scores = Object.fromEntries(
        Object.entries(scoreFields).filter(([, value]) => typeof value === "number"),
      );
      if (Object.keys(scores).length > 0) {
        entry.scores = {
          alignment: scores.alignment,
          user_alignment: scores.userAlignment,
          llm_alignment: scores.llmAlignment,
          coherence: scores.coherence,
          relevance: scores.relevance,
          objectivity: scores.objectivity,
          clarity: scores.clarity,
          conciseness: scores.conciseness,
          accuracy: scores.accuracy,
        };
      }
    }
    return entry;
  });
}

// ── Marker contract (Prompt Builder + clipboard import) ───────────────────────
//
// Each case:
//   <<<ECHO_GOLDEN_CASE>>>
//   <<<ECHO_GOLDEN_QUESTION>>> ... <<<END_ECHO_GOLDEN_QUESTION>>>
//   <<<ECHO_GOLDEN_ANSWER>>> ... <<<END_ECHO_GOLDEN_ANSWER>>>
//   <<<END_ECHO_GOLDEN_CASE>>>

export const ECHO_GOLDEN_CASE_START = "<<<ECHO_GOLDEN_CASE>>>";
export const ECHO_GOLDEN_CASE_END = "<<<END_ECHO_GOLDEN_CASE>>>";
export const ECHO_GOLDEN_QUESTION_START = "<<<ECHO_GOLDEN_QUESTION>>>";
export const ECHO_GOLDEN_QUESTION_END = "<<<END_ECHO_GOLDEN_QUESTION>>>";
export const ECHO_GOLDEN_ANSWER_START = "<<<ECHO_GOLDEN_ANSWER>>>";
export const ECHO_GOLDEN_ANSWER_END = "<<<END_ECHO_GOLDEN_ANSWER>>>";

export type ParsedGoldenCaseDraft = {
  question: string;
  answer: string;
  /** True when case, question, and answer markers are all closed. */
  isComplete: boolean;
};

function extractMarkedSection(
  content: string,
  start: string,
  end: string,
): { text: string; complete: boolean } | null {
  const si = content.indexOf(start);
  if (si < 0) return null;
  const afterStart = content.slice(si + start.length).replace(/^\s*\n?/, "");
  const ei = afterStart.indexOf(end);
  if (ei >= 0) {
    return { text: afterStart.slice(0, ei).trimEnd(), complete: true };
  }
  const nextMarker = afterStart.search(/<<<\/?[A-Z_]+>>>/);
  if (nextMarker >= 0) {
    return { text: afterStart.slice(0, nextMarker).trimEnd(), complete: false };
  }
  return { text: afterStart, complete: false };
}

const STRAY_MARKER_RE = /<<<\/?[A-Z_]+>>>/g;

function cleanParsedText(text: string): string {
  return text.replace(STRAY_MARKER_RE, "").replace(/\n{3,}/g, "\n\n").trim();
}

function parseGoldenCaseInner(inner: string): ParsedGoldenCaseDraft {
  const questionBlock = extractMarkedSection(
    inner,
    ECHO_GOLDEN_QUESTION_START,
    ECHO_GOLDEN_QUESTION_END,
  );
  const answerBlock = extractMarkedSection(inner, ECHO_GOLDEN_ANSWER_START, ECHO_GOLDEN_ANSWER_END);
  const question = cleanParsedText(questionBlock?.text ?? "");
  const answer = cleanParsedText(answerBlock?.text ?? "");
  const isComplete = Boolean(
    questionBlock?.complete && question.trim() && answerBlock?.complete,
  );
  return { question, answer, isComplete };
}

/** Parse every golden-case block in assistant or clipboard text. */
export function parseEchoGoldenCases(content: string): ParsedGoldenCaseDraft[] {
  const results: ParsedGoldenCaseDraft[] = [];
  let searchFrom = 0;

  while (searchFrom < content.length) {
    const si = content.indexOf(ECHO_GOLDEN_CASE_START, searchFrom);
    if (si < 0) break;

    const afterStart = content.slice(si + ECHO_GOLDEN_CASE_START.length).replace(/^\s*\n?/, "");
    const ei = afterStart.indexOf(ECHO_GOLDEN_CASE_END);
    if (ei < 0) {
      results.push(parseGoldenCaseInner(afterStart));
      break;
    }

    results.push(parseGoldenCaseInner(afterStart.slice(0, ei)));
    searchFrom = si + ECHO_GOLDEN_CASE_START.length + ei + ECHO_GOLDEN_CASE_END.length;
  }

  return results;
}

export function formatGoldenCaseMarkers(question: string, answer: string): string {
  const lines = [
    ECHO_GOLDEN_CASE_START,
    ECHO_GOLDEN_QUESTION_START,
    question.trim(),
    ECHO_GOLDEN_QUESTION_END,
  ];
  if (answer.trim()) {
    lines.push(ECHO_GOLDEN_ANSWER_START, answer.trim(), ECHO_GOLDEN_ANSWER_END);
  }
  lines.push(ECHO_GOLDEN_CASE_END);
  return lines.join("\n");
}

export function formatGoldenCasesForClipboard(cases: ParsedGoldenCaseDraft[]): string {
  return cases
    .filter((c) => c.question.trim() || c.answer.trim())
    .map((c) => formatGoldenCaseMarkers(c.question, c.answer))
    .join("\n\n");
}

/** Convert parsed marker blocks into editable UI golden cases. */
export function importGoldenCasesFromMarkerText(text: string): GoldenCase[] {
  const parsed = parseEchoGoldenCases(text);
  const stamp = Date.now();
  return parsed
    .filter((draft) => draft.question.trim())
    .map((draft, index) => {
      const referenceAnswer = draft.answer.trim();
      return {
        id: `gc-import-${stamp}-${index}`,
        prompt: draft.question.trim(),
        referenceAnswer,
        needsReference: referenceAnswer.length === 0,
      };
    });
}
