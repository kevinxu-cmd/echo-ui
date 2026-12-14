/**
 * Recents under the composer on the new-chat state (spec
 * ai/FE/nav-runs-search-spec.md section 4.3). This is the "mine, lately, no
 * query" altitude of history: six rows, no search field, no filters. Full
 * history lives behind global search, reached from the header button.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { useTimeZone } from "~/hooks/use-time-zone";
import { AgentGlyph } from "~/components/chat/agent-glyph";
import { formatRecentTimestamp, type ChatRecentRow } from "~/lib/chat-recents";
import { threadHref } from "~/lib/chat-routes";

export type ChatRecentsProps = {
  rows: ChatRecentRow[];
  /** Opens the search surface with chats in view. */
  onSeeAll: () => void;
  /** Platform-correct hint beside "See all chats"; the caller owns the gate. */
  shortcutHint: string;
};

export function ChatRecents({ rows, onSeeAll, shortcutHint }: ChatRecentsProps) {
  const timeZone = useTimeZone();
  const { t } = useTranslation();
  /**
   * The timestamp is clock- and timezone-dependent, and React 19 does not
   * patch text on a hydration mismatch (the rail hit this; commit ec15ecc7).
   * So the slot renders empty on the server at a reserved width and fills in
   * on the client, which costs one frame and never reflows the row.
   */
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => setNowMs(Date.now()), []);

  return (
    <div className="mx-auto mt-[20px] w-full max-w-[764px] shrink-0">
      <div className="flex h-[28px] items-center justify-between gap-[8px] px-[8px]">
        <span
          className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
        >
          {t("chat.recentsLabel", "Recent")}
        </span>
        <button
          type="button"
          onClick={onSeeAll}
          className="inline-flex shrink-0 items-center gap-[6px] text-[11px] font-medium text-[var(--text-muted)] transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          {t("chat.seeAllChats", "See all chats")}
          <span
            className="shrink-0 text-[11px] font-medium leading-none tracking-wide text-[var(--text-disabled)]"
            aria-hidden
          >
            {shortcutHint}
          </span>
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="flex h-[40px] items-center px-[8px] text-body text-[var(--text-muted)]">
          {t("chat.recentsEmpty", "Your chats will show up here.")}
        </p>
      ) : (
        <div className="flex flex-col gap-px">
          {rows.map((row) => (
            <Link
              key={row.id}
              to={threadHref(row.id)}
              prefetch="intent"
              className="flex h-[40px] items-center gap-[10px] rounded-[8px] px-[8px] transition-colors duration-fast ease-out hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              <AgentGlyph iconName={row.iconName} color={row.color} size="sm" />
              <span className="min-w-0 flex-1 truncate text-body text-[var(--text-primary)]">
                {row.title ?? t("chat.untitled", "Untitled")}
              </span>
              {row.agentName && (
                <span className="shrink-0 text-small text-[var(--text-muted)]">{row.agentName}</span>
              )}
              <span className="min-w-[40px] shrink-0 text-right text-small tabular-nums text-[var(--text-muted)]">
                {nowMs == null ? "" : formatRecentTimestamp(row.updatedAt, nowMs, timeZone)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
