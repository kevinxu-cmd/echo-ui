/**
 * "Recently edited" zone (design §5.2): up to six agents and workflows, most
 * recently authored first.
 *
 * The old name - "Pick up where you left off" - could not say whether it meant
 * building, executing or chatting, so this zone is scoped to building and says
 * so. No chats, no runs: conversation history lives in ⌘K / Chats and run
 * history lives on the workflow page and the Audit trail. Timestamps are edit
 * times, so a workflow that ran minutes ago still reads as last authored
 * whenever it was actually last authored.
 *
 * Each row is differentiated twice, so the kind reads whether you scan the left
 * edge or the right: a per-kind glyph (the agent's own glyph, or a bordered
 * workflow square matching HomeStartGrid's KindGlyph) and a kind badge before
 * the timestamp.
 */
import { Workflow } from "lucide-react";
import { Link } from "react-router";

import { useTimeZone } from "~/hooks/use-time-zone";
import { AgentGlyph } from "~/components/chat/agent-glyph";
import {
  editedHref,
  EDITED_KIND_LABEL,
  type EditedRow,
} from "~/components/home/home-core";
import { formatRunTimestamp } from "~/components/workflow/workflow-overview-logic";
import { tr } from "~/lib/tr";
import { resolveAgentLucideIcon } from "~/utils/agent-icons";
import { cn } from "~/utils/cn";

export type AgentGlyphMeta = { iconName: string | null; color: string | null };

export type HomeEditedListProps = {
  rows: EditedRow[];
  /** Icon and color for every agent, including hidden ones and ones still being prepared, so older rows still show theirs. */
  agentMetaById: Record<string, AgentGlyphMeta>;
  /** The current time, captured once when the page loads, so the server and browser render the same relative times. */
  now: number;
  /** Draw each workflow's own icon (the console + rail page); off keeps the generic glyph. */
  workflowIcons?: boolean;
};

/**
 * Bordered square matching AgentGlyph's `sm` box, for workflow rows: the
 * workflow's own icon when it has one, the generic workflow mark otherwise.
 */
export function WorkflowGlyph({ iconName, className }: { iconName?: string | null; className?: string }) {
  const Icon = resolveAgentLucideIcon(iconName) ?? Workflow;
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-[6px] border border-solid border-[var(--border-subtle)]",
        className,
      )}
      aria-hidden
    >
      <Icon className="size-3.5 text-[var(--text-disabled)]" strokeWidth={2} />
    </span>
  );
}

function RowGlyph({
  row,
  agentMetaById,
  workflowIcons,
}: {
  row: EditedRow;
  agentMetaById: Record<string, AgentGlyphMeta>;
  workflowIcons: boolean;
}) {
  if (row.kind === "workflow") return <WorkflowGlyph iconName={workflowIcons ? row.iconName : null} />;
  const meta = row.agentId ? agentMetaById[row.agentId] : undefined;
  return <AgentGlyph iconName={meta?.iconName} color={meta?.color} size="sm" />;
}

export function HomeEditedList({ rows, agentMetaById, now, workflowIcons = false }: HomeEditedListProps) {
  const timeZone = useTimeZone();
  return (
    <section aria-labelledby="home-edited-heading" className="flex flex-col gap-3">
      <h2
        id="home-edited-heading"
        className="text-[17px] font-semibold text-[var(--text-primary)]"
      >
        {tr("home.edited.heading", "Recently edited")}
      </h2>
      <ul className="flex flex-col gap-px">
        {rows.map((row) => (
          <li key={`${row.kind}:${row.id}`}>
            <Link
              to={editedHref(row)}
              className="-mx-3 flex items-center gap-3 rounded-md px-3 py-2.5 transition-[background-color,transform] duration-base ease-out hover:bg-[var(--bg-secondary)] active:scale-[0.99]"
            >
              <RowGlyph row={row} agentMetaById={agentMetaById} workflowIcons={workflowIcons} />
              <span className="min-w-0 flex-1 truncate text-body text-[var(--text-primary)]">
                {row.title}
              </span>
              <span className="shrink-0 rounded-full border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-0.5 text-caption font-medium text-[var(--text-secondary)]">
                {EDITED_KIND_LABEL[row.kind]}
              </span>
              <span className="shrink-0 whitespace-nowrap text-small text-[var(--text-muted)]">
                {formatRunTimestamp(now, row.editedAt, timeZone)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
