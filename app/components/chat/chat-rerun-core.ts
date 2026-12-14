/**
 * Pure logic for the "Rerun in another agent" flow (design §4.10, plan D7).
 *
 * Three responsibilities:
 * - ordering the agent list for the rerun menu (recents first),
 * - collecting the prompts a rerun will replay, for either scope, and
 * - the sessionStorage handoff between the source thread and the new chat
 *   mount (`stashRerun` on pick, `consumeRerun` on arrival).
 *
 * Scope is either a single prompt (the user turn preceding the chosen
 * assistant message) or the whole conversation (every user turn, in order).
 * A whole-conversation rerun is replayed turn by turn by the route's driver,
 * which is why the payload carries an ordered `prompts` array rather than a
 * single string.
 */

export const RERUN_STORAGE_KEY = "echo.chat-rerun.v1";

export type RerunScope = "prompt" | "conversation";

export type RerunPayload = {
  /** Target agent for the new thread. */
  agentId: string;
  /** Prompts to replay, in order. Exactly one for a single-prompt rerun. */
  prompts: string[];
  /** Which scope produced `prompts`; drives auto-replay vs. prefill. */
  scope: RerunScope;
  /** Source thread, for the "Rerun of" chip link. */
  fromChatId: string;
  /** Source thread title at the moment of the rerun. */
  fromTitle: string;
};

/**
 * Order agents for the rerun menu: agents that have a recent chat first
 * (by their most recent chat, newest first), then the rest alphabetically.
 * Ties on recency fall back to name order so the result is deterministic.
 * Sidebar rows pointing at unknown agents are ignored. Non-mutating.
 */
export function orderAgentsByRecency<T extends { id: string; name: string }>(
  agentOptions: T[],
  sidebarRows: { agentId: string; updatedAt: number }[],
): T[] {
  const knownIds = new Set(agentOptions.map((agent) => agent.id));
  const latestByAgent = new Map<string, number>();
  for (const row of sidebarRows) {
    if (!knownIds.has(row.agentId)) continue;
    const previous = latestByAgent.get(row.agentId);
    if (previous === undefined || row.updatedAt > previous) {
      latestByAgent.set(row.agentId, row.updatedAt);
    }
  }

  const recent: T[] = [];
  const rest: T[] = [];
  for (const agent of agentOptions) {
    (latestByAgent.has(agent.id) ? recent : rest).push(agent);
  }
  recent.sort((a, b) => {
    const byRecency = (latestByAgent.get(b.id) ?? 0) - (latestByAgent.get(a.id) ?? 0);
    if (byRecency !== 0) return byRecency;
    return a.name.localeCompare(b.name);
  });
  rest.sort((a, b) => a.name.localeCompare(b.name));
  return [...recent, ...rest];
}

type TurnLike = { id: string; role: string; content: string };

/**
 * The prompts a rerun should replay.
 *
 * - `"prompt"`: the nearest user turn at or before `anchorMessageId`, as a
 *   one-element array. Empty when the anchor is unknown or nothing precedes it.
 * - `"conversation"`: every user turn in the thread, in order, ignoring the
 *   anchor entirely.
 *
 * Blank turns are dropped in both scopes, since the send path rejects them and
 * a blank entry would stall the replay driver.
 */
export function collectRerunPrompts(
  messages: TurnLike[],
  scope: RerunScope,
  anchorMessageId?: string,
): string[] {
  if (scope === "conversation") {
    return messages
      .filter((m) => m.role === "user")
      .map((m) => m.content.trim())
      .filter((content) => content.length > 0);
  }

  const anchor = messages.findIndex((m) => m.id === anchorMessageId);
  if (anchor === -1) return [];
  for (let i = anchor; i >= 0; i -= 1) {
    if (messages[i].role !== "user") continue;
    const content = messages[i].content.trim();
    return content.length > 0 ? [content] : [];
  }
  return [];
}

/** How many user turns a whole-conversation rerun would replay. */
export function countConversationPrompts(messages: TurnLike[]): number {
  return collectRerunPrompts(messages, "conversation").length;
}

/**
 * Stage a rerun handoff for the next new-chat mount. SSR-safe and
 * storage-failure-safe: a blocked sessionStorage just means the rerun
 * opens a blank new chat.
 */
export function stashRerun(payload: RerunPayload): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(RERUN_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage unavailable (quota / privacy mode): degrade to a plain new chat.
  }
}

/**
 * Read AND clear the staged rerun payload. Returns `null` when there is
 * nothing staged, when storage is unreachable, or when the stored value is
 * not a well-formed payload (garbage never propagates to the composer).
 */
export function consumeRerun(): RerunPayload | null {
  if (typeof window === "undefined") return null;
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(RERUN_STORAGE_KEY);
    window.sessionStorage.removeItem(RERUN_STORAGE_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const candidate = parsed as Record<string, unknown>;
  if (
    typeof candidate.agentId !== "string" ||
    typeof candidate.fromChatId !== "string" ||
    typeof candidate.fromTitle !== "string" ||
    (candidate.scope !== "prompt" && candidate.scope !== "conversation") ||
    !Array.isArray(candidate.prompts) ||
    candidate.prompts.length === 0 ||
    !candidate.prompts.every((p) => typeof p === "string" && p.trim().length > 0)
  ) {
    return null;
  }
  return {
    agentId: candidate.agentId,
    prompts: candidate.prompts as string[],
    scope: candidate.scope,
    fromChatId: candidate.fromChatId,
    fromTitle: candidate.fromTitle,
  };
}
