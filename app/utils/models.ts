export type LiteLLMModelId =
  | "claude-haiku-4-5-20251001"
  | "gpt-4o-mini"
  | "gpt-4o"
  | "gpt-4o-mini-search-preview"
  | "gpt-4o-search-preview"
  | "claude-sonnet-4-20250514"
  | "claude-sonnet-4-20250514-no-search"
  | "gemini-2.5-flash"
  | "gemini/gemini-3.1-flash-lite"
  | "gemini-2.5-pro"
  | (string & {});

export type LiteLLMModelOption = {
  id: LiteLLMModelId;
  label: string;
  provider: string;
  supportsReasoning?: boolean;
  thinkingToggleable?: boolean;
  reasoningEfforts?: ReasoningEffort[];
};

export type ReasoningEffort = "none" | "minimal" | "low" | "medium" | "high" | "xhigh";

const REASONING_EFFORT_LADDER: ReasoningEffort[] = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
];

export function chatReasoningEffort(
  model: LiteLLMModelOption | undefined,
  thinking: boolean,
): ReasoningEffort | undefined {
  if (!model?.thinkingToggleable) return undefined;
  const rank = (effort: ReasoningEffort) => REASONING_EFFORT_LADDER.indexOf(effort);
  const [lowest, ...thinkingEfforts] = [...(model.reasoningEfforts ?? [])].sort(
    (a, b) => rank(a) - rank(b),
  );
  if (!thinking || thinkingEfforts.length === 0) return lowest;
  const distance = (effort: ReasoningEffort) => Math.abs(rank(effort) - rank("medium"));
  return thinkingEfforts.reduce((best, effort) =>
    distance(effort) < distance(best) ||
    (distance(effort) === distance(best) && rank(effort) < rank(best))
      ? effort
      : best,
  );
}

const GEMINI_FLASH_LITE_MODEL_IDS = [
  "gemini/gemini-3.1-flash-lite",
  "gemini-3.1-flash-lite",
] as const;

const OPENAI_DEFAULT_MODEL_IDS = ["gpt-4o-mini", "openai/gpt-4o-mini"] as const;

const ANTHROPIC_DEFAULT_MODEL_IDS = [
  "claude-sonnet-4-20250514-no-search",
  "anthropic/claude-sonnet-4-20250514-no-search",
] as const;

/** Pick the default chat model from the LiteLLM catalog (mirrors backend seed resolution). */
export function resolveDefaultChatModelId(models: LiteLLMModelOption[]): LiteLLMModelId {
  if (models.length === 0) return "gemini/gemini-3.1-flash-lite";

  const findById = (ids: readonly string[]) => models.find((model) => ids.includes(model.id))?.id;

  if (models.some((model) => model.provider === "Google")) {
    const preferred = findById(GEMINI_FLASH_LITE_MODEL_IDS);
    if (preferred) return preferred;
    const fuzzy = models.find((model) => model.id.includes("3.1-flash-lite"));
    if (fuzzy) return fuzzy.id;
  }

  if (models.some((model) => model.provider === "OpenAI")) {
    const preferred = findById(OPENAI_DEFAULT_MODEL_IDS);
    if (preferred) return preferred;
  }

  if (models.some((model) => model.provider === "Anthropic")) {
    const preferred = findById(ANTHROPIC_DEFAULT_MODEL_IDS);
    if (preferred) return preferred;
  }

  return models[0].id;
}
