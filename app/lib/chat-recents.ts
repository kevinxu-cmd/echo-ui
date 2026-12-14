/**
 * Rows for the Recents block under the chat composer (spec
 * ai/FE/nav-runs-search-spec.md section 4.3).
 *
 * Import-free so the route, the component and the tests share one definition
 * of what "recent" means. The timestamp formatter takes `now` as an argument
 * rather than reading the clock, because the caller renders it only after
 * mount: React 19 does not patch text on a hydration mismatch, and neither
 * "is this today" nor the viewer's timezone is knowable on the server.
 */

import { formatShortDate } from "~/utils/format";

export type ChatRecentsSource = {
  id: string;
  agentId: string;
  title: string | null;
  updatedAt: number;
};

export type ChatRecentsAgent = {
  id: string;
  name: string;
  iconName?: string | null;
  color?: string | null;
};

export type ChatRecentRow = {
  id: string;
  /** Null when the chat has no title; the caller supplies the translated fallback. */
  title: string | null;
  /** Null when the agent is gone; the caller supplies the translated fallback. */
  agentName: string | null;
  iconName: string | null;
  color: string | null;
  updatedAt: number;
};

/** The board shows six rows and six is the count. */
export const CHAT_RECENTS_COUNT = 6;

export function buildChatRecentRows(
  chats: readonly ChatRecentsSource[],
  agents: readonly ChatRecentsAgent[],
  opts?: {
    renamedTitles?: ReadonlyMap<string, string>;
    deletedIds?: ReadonlySet<string>;
    limit?: number;
  },
): ChatRecentRow[] {
  const byId = new Map(agents.map((agent) => [agent.id, agent]));
  const limit = opts?.limit ?? CHAT_RECENTS_COUNT;
  return chats
    .filter((chat) => !opts?.deletedIds?.has(chat.id))
    .slice()
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, limit)
    .map((chat) => {
      const agent = byId.get(chat.agentId);
      return {
        id: chat.id,
        title: opts?.renamedTitles?.get(chat.id) ?? chat.title,
        agentName: agent?.name ?? null,
        iconName: agent?.iconName ?? null,
        color: agent?.color ?? null,
        updatedAt: chat.updatedAt,
      };
    });
}

/** `HH:mm` for today, `MMM D` for anything older, exactly as the board shows. */
export function formatRecentTimestamp(ts: number, nowMs: number, timeZone: string): string {
  const day = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone });
  if (day.format(ts) !== day.format(nowMs)) return formatShortDate(ts, timeZone);
  return new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(ts);
}
