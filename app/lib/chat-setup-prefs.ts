import type { SettableAgentVisibility } from "~/lib/agents.server";
import { visibilityUsesTeamPicker } from "~/lib/resource-visibility";

/** Per-chat reranking strategy. Mirrors the backend ``RagRerankingConfig.reranker_type``. */
export type RerankModel = "cross_encoder" | "llm";

/**
 * Knowledge Base state shared across the pre-chat wizard, the composer pill, and
 * the "+" add-menu — one source of truth so the three stay in sync. ``enabled``
 * maps to the backend ``enable_rag``; ``rerank``/``rerankModel`` map to the
 * per-chat reranking controls. Never surfaced to users as "RAG".
 */
export type KnowledgeState = {
  enabled: boolean;
  rerank: boolean;
  rerankModel: RerankModel;
};

/** Resolved pre-chat setup: starts the session and is persisted as the user's default. */
export type ChatSetupConfig = {
  agentId: string;
  visibility: SettableAgentVisibility;
  teamIds: string[];
  /** Team visibility only: true → all members of the chosen teams can view; false → only you, team admins, and org admins. */
  teamAllMembers: boolean;
  knowledge: KnowledgeState;
};

export const DEFAULT_KNOWLEDGE: KnowledgeState = {
  enabled: true,
  rerank: false,
  rerankModel: "cross_encoder",
};

/**
 * The reranking control is surfaced as a single three-state switch. The two
 * underlying fields collapse to one of: off (no rerank), standard (cross-encoder,
 * no extra cost), or advanced (LLM rerank, spends tokens).
 */
export type RerankLevel = "off" | "standard" | "advanced";

/** Current reranking level derived from the `rerank`/`rerankModel` fields. */
export function rerankLevel(knowledge: KnowledgeState): RerankLevel {
  if (!knowledge.rerank) return "off";
  return knowledge.rerankModel === "llm" ? "advanced" : "standard";
}

/** Apply a reranking level back onto the knowledge state. */
export function applyRerankLevel(
  knowledge: KnowledgeState,
  level: RerankLevel,
): KnowledgeState {
  switch (level) {
    case "off":
      return { ...knowledge, rerank: false };
    case "advanced":
      return { ...knowledge, rerank: true, rerankModel: "llm" };
    default:
      return { ...knowledge, rerank: true, rerankModel: "cross_encoder" };
  }
}

/** Visibility default per product spec. */
export const DEFAULT_VISIBILITY: SettableAgentVisibility = "personal";

const STORAGE_PREFIX = "echo.chat-setup.v1";

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}:${userId}`;
}

/** Stored shape — ``agentId`` may point at a persona that no longer exists; callers validate. */
type StoredChatSetup = {
  agentId?: string;
  visibility?: SettableAgentVisibility;
  teamIds?: string[];
  teamAllMembers?: boolean;
  knowledge?: Partial<KnowledgeState>;
  thinking?: boolean;
};

function isVisibility(value: unknown): value is SettableAgentVisibility {
  return value === "personal" || value === "team_level" || value === "org_level";
}

function normalizeKnowledge(value: Partial<KnowledgeState> | undefined): KnowledgeState {
  return {
    enabled: value?.enabled ?? DEFAULT_KNOWLEDGE.enabled,
    rerank: value?.rerank ?? DEFAULT_KNOWLEDGE.rerank,
    rerankModel: value?.rerankModel === "llm" ? "llm" : "cross_encoder",
  };
}

export function loadChatSetupPrefs(userId: string): StoredChatSetup | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredChatSetup;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/** Merge Knowledge Base prefs into saved setup without clobbering other fields. */
export function saveKnowledgePrefs(userId: string, knowledge: KnowledgeState): void {
  if (typeof window === "undefined") return;
  try {
    const stored = loadChatSetupPrefs(userId) ?? {};
    window.localStorage.setItem(
      storageKey(userId),
      JSON.stringify({ ...stored, knowledge } satisfies StoredChatSetup),
    );
  } catch {
    // Best-effort.
  }
}

/** Merge the chosen agent into saved setup without clobbering other fields. */
export function saveAgentPref(userId: string, agentId: string): void {
  if (typeof window === "undefined") return;
  try {
    const stored = loadChatSetupPrefs(userId) ?? {};
    window.localStorage.setItem(
      storageKey(userId),
      JSON.stringify({ ...stored, agentId } satisfies StoredChatSetup),
    );
  } catch {
    // Best-effort.
  }
}

export function loadThinkingPref(userId: string): boolean {
  return loadChatSetupPrefs(userId)?.thinking === true;
}

export function saveThinkingPref(userId: string, thinking: boolean): void {
  if (typeof window === "undefined") return;
  try {
    const stored = loadChatSetupPrefs(userId) ?? {};
    window.localStorage.setItem(
      storageKey(userId),
      JSON.stringify({ ...stored, thinking } satisfies StoredChatSetup),
    );
  } catch {
    return;
  }
}

export type ChatRagSummary = {
  ragEnabled?: boolean | null;
  ragReranking?: boolean | null;
  ragRerankingType?: string | null;
};

/** Map persisted chat RAG fields to composer Knowledge state. */
export function knowledgeFromChatRag(summary: ChatRagSummary | null | undefined): KnowledgeState | null {
  if (!summary || summary.ragEnabled == null) return null;
  return {
    enabled: summary.ragEnabled,
    rerank: summary.ragReranking ?? DEFAULT_KNOWLEDGE.rerank,
    rerankModel: summary.ragRerankingType === "llm" ? "llm" : "cross_encoder",
  };
}

/** Prefer per-chat RAG when persisted; otherwise fall back to saved user defaults. */
export function resolveKnowledgeState(
  chatRag: ChatRagSummary | null | undefined,
  stored: StoredChatSetup | null,
): KnowledgeState {
  return knowledgeFromChatRag(chatRag) ?? normalizeKnowledge(stored?.knowledge);
}

/**
 * Resolve the wizard's initial values from saved prefs, falling back to spec
 * defaults. ``agentId`` is only kept when it still matches a selectable persona;
 * team scope is only kept for visibility tiers that use the team picker
 * (personal and team-level).
 */
export function resolveInitialSetup(
  stored: StoredChatSetup | null,
  validAgentIds: string[],
): ChatSetupConfig {
  const visibility = isVisibility(stored?.visibility) ? stored.visibility : DEFAULT_VISIBILITY;
  return {
    agentId: stored?.agentId && validAgentIds.includes(stored.agentId) ? stored.agentId : "",
    visibility,
    teamIds:
      visibilityUsesTeamPicker(visibility) && Array.isArray(stored?.teamIds)
        ? stored.teamIds.filter((id): id is string => typeof id === "string")
        : [],
    teamAllMembers: typeof stored?.teamAllMembers === "boolean" ? stored.teamAllMembers : true,
    knowledge: normalizeKnowledge(stored?.knowledge),
  };
}
