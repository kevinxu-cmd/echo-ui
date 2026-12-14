/**
 * "Start a task" zone (design §5.3): two fixed rows, both executing. Each row
 * label names its verb, so there is nothing to confuse with a building zone.
 *
 *   1. "Chat with an agent" - the Agent Library's own `AgentCard`, opening a
 *      new chat with that agent.
 *   2. "Run a workflow" - the Workflow Library's own `WorkflowCard`, opening
 *      the workflow.
 *
 * Both rows draw the same cards the libraries do, so an agent or workflow looks
 * like itself wherever it appears. Neither row grows: an "all" link carries the
 * overflow to its library, which is where browsing forty of them belongs.
 *
 * The v5 third row ("build something new") moved to the page header, which is
 * where the only above-the-fold *building* content belongs - see
 * home-header.tsx. That leaves this zone purely executing, and means it can now
 * be empty: a workspace with no agents and no workflows renders nothing at all
 * rather than a heading with no rows under it.
 */
import { Pin, PinOff } from "lucide-react";
import { Link } from "react-router";

import { AgentCard } from "~/components/agent/agent-card";
import { runsCountLabel } from "~/components/chat/agent-selector-logic";
import { chatStartHref, type StartCard } from "~/components/home/home-core";
import { LIBRARY_CARD_ACTIONS_CLASS } from "~/components/library/library-row-menu";
import { Button } from "~/components/ui/atoms/button";
import { WorkflowCard } from "~/components/workflow/workflow-card";
import { useTimeZone } from "~/hooks/use-time-zone";
import type { WorkflowActivityStatus } from "~/lib/priority-types";
import { tr } from "~/lib/tr";
import { formatShortDate } from "~/utils/format";

const ROW_LABEL_CLASS =
  "text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]";

const ROW_LINK_CLASS =
  "text-small font-medium text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:text-[var(--text-primary)]";

/**
 * The libraries' card grid, at Home's narrower column. At two across the third
 * card would sit alone on a second row, so it waits for the "all" link instead.
 */
const ROW_GRID_CLASS =
  "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 sm:max-lg:[&>:nth-child(3)]:hidden";

/** The card's whole-surface link, as the libraries draw it. */
const OVERLAY_CLASS = "absolute inset-0 z-0 rounded-[10px] focus:outline-none";

function publisherLabel(card: { ownedByUser: boolean; publishedByName: string | null }): string {
  if (card.ownedByUser) return tr("common.you", "you");
  return card.publishedByName?.trim() || tr("common.unknown", "Unknown");
}

/**
 * Pin toggle in the card header's action slot, revealed on hover like the
 * libraries' row menu and styled as its trigger. The pinned state itself is
 * the card's own corner mark.
 */
function PinButton({ name, pinned, onToggle }: { name: string; pinned: boolean; onToggle: () => void }) {
  const Icon = pinned ? PinOff : Pin;
  return (
    <span className={LIBRARY_CARD_ACTIONS_CLASS}>
      <Button
        variant="secondary"
        size="icon"
        aria-pressed={pinned}
        aria-label={
          pinned
            ? tr("home.start.unpinItem", "Unpin {{name}}", { name })
            : tr("home.start.pinItem", "Pin {{name}}", { name })
        }
        onClick={onToggle}
        className="size-7 rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
      >
        <Icon className="size-4" strokeWidth={2} aria-hidden />
      </Button>
    </span>
  );
}

/** Row header: a quiet micro-label, with the row's "all" escape on the right. */
function RowHeader({
  label,
  link,
}: {
  label: string;
  link?: { to: string; text: string };
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <p className={ROW_LABEL_CLASS}>{label}</p>
      {link ? (
        <Link to={link.to} className={ROW_LINK_CLASS}>
          {link.text} ›
        </Link>
      ) : null}
    </div>
  );
}

export type HomeStartGridProps = {
  agents: StartCard[];
  workflows: StartCard[];
  /** Totals behind the row caps, so each "all" link names the real number. */
  agentTotal: number;
  workflowTotal: number;
  /**
   * Live state per workflow id, from the same Priority poll as the bell. A
   * workflow that is running, waiting or failed says so on its card.
   */
  workflowStatuses: Readonly<Record<string, WorkflowActivityStatus>>;
  onTogglePin: (card: StartCard) => void;
};

export function HomeStartGrid({
  agents,
  workflows,
  agentTotal,
  workflowTotal,
  workflowStatuses,
  onTogglePin,
}: HomeStartGridProps) {
  const timeZone = useTimeZone();
  // Nothing to launch yet - the header's build rail is the whole offer.
  if (agents.length === 0 && workflows.length === 0) return null;

  return (
    <section aria-labelledby="home-start-heading" className="flex flex-col gap-5">
      <h2
        id="home-start-heading"
        className="text-[17px] font-semibold text-[var(--text-primary)]"
      >
        {tr("home.start.heading", "Start a task")}
      </h2>

      {agents.length > 0 ? (
        <div className="flex flex-col gap-2">
          <RowHeader
            label={tr("home.start.chatRow", "Chat with an agent")}
            link={{
              to: "/agent-library",
              // Naming the total is the signal that more exist than fit.
              text:
                agentTotal > agents.length
                  ? tr("home.start.allAgentsCount", "All {{count}} agents", { count: agentTotal })
                  : tr("home.start.allAgents", "All agents"),
            }}
          />
          <div className={ROW_GRID_CLASS}>
            {agents.map((card) => {
              if (card.kind !== "agent") return null;
              const { agent } = card;
              return (
                <AgentCard
                  key={card.id}
                  id={`home-agent-${card.id}`}
                  overlay={
                    <Link
                      to={chatStartHref(card.id)}
                      aria-label={tr("home.start.chatWith", "Chat with {{name}}", { name: agent.name })}
                      className={OVERLAY_CLASS}
                    />
                  }
                  iconName={agent.iconName}
                  color={agent.color}
                  name={agent.name}
                  blurb={agent.blurb}
                  blurbLines={2}
                  tags={agent.tags}
                  connectorProviders={agent.connectorProviders}
                  publisher={publisherLabel(agent)}
                  publishedOn={agent.updatedAt != null ? formatShortDate(agent.updatedAt, timeZone) : null}
                  runs={runsCountLabel(agent.runCount, tr)}
                  pinned={card.pinned}
                  headerTrailing={
                    <PinButton name={agent.name} pinned={card.pinned} onToggle={() => onTogglePin(card)} />
                  }
                />
              );
            })}
          </div>
        </div>
      ) : null}

      {workflows.length > 0 ? (
        <div className="flex flex-col gap-2">
          <RowHeader
            label={tr("home.start.workflowRow", "Run a workflow")}
            link={{
              to: "/workflow",
              text:
                workflowTotal > workflows.length
                  ? tr("home.start.allWorkflowsCount", "All {{count}} workflows", { count: workflowTotal })
                  : tr("home.start.allWorkflows", "All workflows"),
            }}
          />
          <div className={ROW_GRID_CLASS}>
            {workflows.map((card) => {
              if (card.kind !== "workflow") return null;
              const { workflow } = card;
              return (
                <WorkflowCard
                  key={card.id}
                  id={`home-workflow-${card.id}`}
                  overlay={
                    <Link
                      to={`/workflow/${encodeURIComponent(card.id)}`}
                      aria-label={tr("workflow.library.viewWorkflow", "View workflow {{name}}", {
                        name: workflow.name,
                      })}
                      className={OVERLAY_CLASS}
                    />
                  }
                  iconName={workflow.iconName}
                  name={workflow.name}
                  description={workflow.description}
                  graphShape={workflow.graphShape}
                  triggerKinds={workflow.triggerKinds}
                  cronExpression={workflow.cronExpression}
                  cronTimezone={workflow.cronTimezone}
                  nodeCount={workflow.nodeCount}
                  connectorProviders={workflow.connectorProviders}
                  status={workflowStatuses[card.id] ?? "idle"}
                  lastRunAt={workflow.lastRunAt}
                  runCount={workflow.runCount}
                  publisher={publisherLabel(workflow)}
                  publishedOn={formatShortDate(workflow.updatedAt, timeZone)}
                  pinned={card.pinned}
                  headerTrailing={
                    <PinButton name={workflow.name} pinned={card.pinned} onToggle={() => onTogglePin(card)} />
                  }
                />
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
