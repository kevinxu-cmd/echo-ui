import { CircleAlert, Flag, Hourglass, type LucideIcon } from "lucide-react";
import { Link } from "react-router";

import type { AttentionKind, AttentionRow } from "~/utils/audit-logs-overview";

export type AlertSection = {
  kind: AttentionKind;
  rows: AttentionRow[];
  viewAllHref: string;
};

// Failing and flagged count the last 24h whatever the Dashboard's period, and the pills sit
// beside that period's control, so they name their own window. Waiting is a now-state.
const CLAUSE: Record<AttentionKind, (count: number) => string> = {
  waiting: (n) => `${n} ${n === 1 ? "run" : "runs"} waiting on a person`,
  failing: (n) => `${n} ${n === 1 ? "workflow" : "workflows"} failing in the last 24h`,
  flagged: (n) => `${n} flagged ${n === 1 ? "chat" : "chats"} in the last 24h`,
};

/** Each signal's icon, in the colour of the run state it reports; the text stays ink. */
const MARK: Record<AttentionKind, { Icon: LucideIcon; color: string }> = {
  waiting: { Icon: Hourglass, color: "var(--accent-dark-yellow)" },
  failing: { Icon: CircleAlert, color: "var(--accent-red)" },
  flagged: { Icon: Flag, color: "var(--accent-red)" },
};

/** Same height and chrome as the period control it sits beside. */
const PILL =
  "flex h-8 min-w-0 shrink-0 items-center gap-1.5 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 text-small font-medium text-[var(--text-primary)] no-underline transition-colors duration-fast ease-out hover:border-[var(--border-default)] hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

/**
 * What needs a person right now, as pills in the Dashboard heading row: one per
 * present signal, each linking to its list. Renders nothing when all is clear.
 */
export function OverviewAlertLine({ sections }: { sections: AlertSection[] }) {
  const present = sections.filter((section) => section.rows.length > 0);
  if (present.length === 0) return null;

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
      {present.map((section) => {
        const { Icon, color } = MARK[section.kind];
        return (
          <Link key={section.kind} to={section.viewAllHref} prefetch="intent" className={PILL}>
            <Icon className="size-3.5 shrink-0" style={{ color }} strokeWidth={2} aria-hidden />
            <span className="truncate">{CLAUSE[section.kind](section.rows.length)}</span>
          </Link>
        );
      })}
    </div>
  );
}
