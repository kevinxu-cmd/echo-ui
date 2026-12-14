import { type ReactNode } from "react";
import { Workflow as WorkflowGlyph } from "lucide-react";

import { WorkflowStatusIndicator } from "~/components/priority/priority-presentation";
import {
  ConnectorMarks,
  CONNECTOR_OVERFLOW_CLASS,
} from "~/components/ui/molecules/connector-marks";
import { LibraryCard } from "~/components/ui/molecules/library-card";
import {
  activityLabel,
  nodeCountLabel,
  triggerSummary,
  workflowCardNoDescription,
} from "~/components/workflow/workflow-card-logic";
import { WorkflowGraphThumbnail } from "~/components/workflow/workflow-graph-thumbnail";
import type { WorkflowGraphShape } from "~/components/workflow/workflow-graph-thumbnail-layout";
import type { WorkflowActivityStatus } from "~/lib/priority-types";
import { resolveAgentLucideIcon } from "~/utils/agent-icons";
import { cardArt } from "~/utils/card-art";
import { cn } from "~/utils/cn";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/** Meta-row pill, styled to match a tag pill without being routed through
 *  `TagsCell` - these are derived facts, not user-authored labels. */
const META_PILL_CLASS =
  "inline-flex shrink-0 items-center rounded-md shadow-elevation-0 border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-[8px] py-[4px] text-[11px] font-medium leading-none text-[var(--text-secondary)]";

/**
 * Neutral workflow badge: the `AgentIconBadge` xs footprint so workflow cards
 * line up with agent cards, but the list view's `RowAvatar` treatment (no tint)
 * so the workflow grid and the workflow list agree with each other. Workflows
 * persist `icon_name` only, so there is no per-workflow colour to tint with.
 *
 * The fallback is the workflow glyph rather than the bolt it used to be. The
 * bolt means *trigger*, so an un-iconed workflow was wearing the mark of the
 * one node inside itself - a part standing in for the whole.
 */
function WorkflowIconBadge({ iconName }: { iconName?: string | null }) {
  const Icon = resolveAgentLucideIcon(iconName) ?? WorkflowGlyph;
  return (
    <div
      className="flex size-6 shrink-0 items-center justify-center rounded-[8px] border-[1.4px] border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
      aria-hidden
    >
      <Icon className="size-[14px] text-[var(--text-disabled)]" strokeWidth={2} />
    </div>
  );
}

export type WorkflowCardProps = {
  id?: string;
  className?: string;
  /** Absolutely-positioned interactive layer (`absolute inset-0 z-0`). */
  overlay?: ReactNode;
  iconName?: string | null;
  name: string;
  /** Versioned snapshot field; empty for every workflow published before capture existed. */
  description: string;
  /**
   * Topology for the graph thumbnail. Null when the API had nothing to draw -
   * no active version, or a graph too dense to read at card size - in which
   * case the band is dropped and the node-count pill carries the size alone.
   */
  graphShape?: WorkflowGraphShape | null;
  /** Kinds that can start this workflow (`webhook`, `cron`, ...). Empty = manual. */
  triggerKinds: string[];
  /** Cron for a scheduled workflow, so the chip can show its real cadence. */
  cronExpression: string | null;
  /** Shown as the chip's tooltip - a cadence without its zone is ambiguous. */
  cronTimezone: string | null;
  nodeCount: number;
  /** Distinct connector provider slugs, e.g. ["github", "slack"]. */
  connectorProviders: string[];
  /** Live activity from the Priority store, keyed by workflow id and defaulted
   *  to "idle" upstream so this component never has to guess a missing entry. */
  status: WorkflowActivityStatus;
  lastRunAt: number | null;
  runCount: number;
  publisher: string;
  /** Pre-formatted publish date, e.g. "Jul 13". */
  publishedOn: string | null;
  /** Right after the name: the version badge; see `LibraryCard`. */
  nameBadge?: ReactNode;
  /** Trailing header slot: the row-actions menu. */
  headerTrailing?: ReactNode;
  pinned?: boolean;
};

/**
 * Published-workflow card for the Workflow Library grid. A thin adapter over
 * `LibraryCard`.
 *
 * The semantic split: the meta row carries what the workflow IS - how it runs
 * (trigger), how big it is (nodes), and what it touches (connectors) - while
 * the tray carries provenance and liveness (publisher/date, last run, runs).
 * The graph band between them carries what the pills cannot say: whether those
 * nodes form a straight line or fan out and rejoin.
 *
 * The meta row sits ABOVE the blurb here, unlike the agent card. Those facts
 * are structural and present on every workflow, whereas the description is
 * optional prose that most published workflows still lack; scanning the grid
 * by trigger and connectors beats scanning it by "No description". For the same
 * reason the prose clamps to two lines rather than the agent card's three.
 */
export function WorkflowCard({
  id,
  className,
  overlay,
  iconName,
  name,
  description,
  graphShape,
  triggerKinds,
  cronExpression,
  cronTimezone,
  nodeCount,
  connectorProviders,
  status,
  lastRunAt,
  runCount,
  publisher,
  publishedOn,
  nameBadge,
  headerTrailing,
  pinned = false,
}: WorkflowCardProps) {
  const blurb = description.trim();
  const trigger = triggerSummary(triggerKinds, cronExpression);
  return (
    <LibraryCard
      id={id}
      className={className}
      overlay={overlay}
      art={cardArt(id ?? name, "workflow", "banner")}
      icon={<WorkflowIconBadge iconName={iconName} />}
      name={name}
      connectors={
        connectorProviders.length > 0 ? <ConnectorMarks providers={connectorProviders} /> : null
      }
      blurb={blurb || <span className="text-[var(--text-disabled)]">{workflowCardNoDescription()}</span>}
      blurbLines={2}
      media={<WorkflowGraphThumbnail shape={graphShape} />}
      metaPlacement="above-blurb"
      // The graph band already carries its own air above and below the drawing.
      bodyGapClassName="gap-0.5"
      meta={
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <Tooltip label={cronTimezone ?? undefined}>
            <span className={cn(META_PILL_CLASS, "gap-1")}>
              <trigger.Icon className="size-3 shrink-0" strokeWidth={2} aria-hidden />
              <span className="truncate">{trigger.label}</span>
            </span>
          </Tooltip>
          {trigger.extraCount > 0 ? (
            <span className={CONNECTOR_OVERFLOW_CLASS}>+{trigger.extraCount}</span>
          ) : null}
          <span className={cn(META_PILL_CLASS, "tabular-nums")}>{nodeCountLabel(nodeCount)}</span>
          <span className="ml-auto flex shrink-0 items-center">
            <WorkflowStatusIndicator status={status} />
          </span>
        </span>
      }
      trayLeading={
        <>
          {publisher}
          {publishedOn ? <span className="text-[color:color-mix(in_srgb,var(--text-muted)_72%,transparent)] tabular-nums"> · {publishedOn}</span> : null}
        </>
      }
      trayTrailing={activityLabel(lastRunAt, runCount)}
      nameBadge={nameBadge}
      headerTrailing={headerTrailing}
      pinned={pinned}
    />
  );
}
