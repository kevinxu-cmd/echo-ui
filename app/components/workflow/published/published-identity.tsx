/**
 * Identity row for the published view: the workflow's icon and name on the
 * left, the connectors it touches on the right, sitting directly above the
 * page nav - the same shape the agent builder puts above its step nav
 * (`api.agent-setting.tsx` identityContent), at the same 48px height and 22px
 * heading type.
 *
 * The connector tiles carry no heading. At this size and position a row of
 * provider marks reads as "what this uses" without being told, and the label
 * was spending a line to say something the icons already say.
 *
 * The description is not repeated here. The Overview body already leads with
 * it, and a second copy under the name only restated that paragraph.
 */

import { Workflow as WorkflowGlyph } from "lucide-react";

import { ProviderIcon } from "~/components/icons/provider-icon";
import { resolveAgentLucideIcon } from "~/utils/agent-icons";
import type { WorkflowConnector } from "./published-overview-logic";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/**
 * One connector the workflow uses. Write-capable connectors keep the warm
 * treatment: it is the one distinction worth surfacing to someone deciding
 * whether to adopt, and it survives losing the label because the colour and
 * the accessible name both carry it.
 */
export function ConnectorTile({ connector }: { connector: WorkflowConnector }) {
  const label = connector.writes
    ? `${connector.label} · writes to an external system`
    : connector.label;
  return (
    <Tooltip label={label}>
      <span
        role="img"
        aria-label={label}
        className={`flex size-[30px] shrink-0 items-center justify-center rounded-[9px] border border-solid transition-transform duration-fast ease-out hover:-translate-y-px motion-reduce:hover:translate-y-0 ${
          connector.writes
            ? "border-[var(--accent-orange)]/40 bg-[var(--accent-orange-tint)]"
            : "border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
        }`}
      >
        <ProviderIcon slug={connector.iconSlug} size={16} />
      </span>
    </Tooltip>
  );
}

export function PublishedIdentity({
  name,
  iconName,
  connectors,
}: {
  name: string;
  iconName: string | null;
  connectors: WorkflowConnector[];
}) {
  // Workflows persist `icon_name` only (no per-workflow colour), so the badge
  // stays neutral - the same call `workflow-card.tsx` makes, fallback included.
  const Icon = resolveAgentLucideIcon(iconName) ?? WorkflowGlyph;
  return (
    <div className="flex h-12 shrink-0 items-center gap-3">
      <span
        className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
        aria-hidden
      >
        <Icon className="size-[18px] text-[var(--text-secondary)]" strokeWidth={2} />
      </span>
      <Tooltip label={name}>
        <h2
          className="min-w-0 flex-1 truncate text-[22px] font-semibold leading-none tracking-heading text-[var(--text-primary)]"
          style={{ fontFamily: "var(--font-heading)" }}
        >
          {name}
        </h2>
      </Tooltip>
      {connectors.length > 0 ? (
        <div className="flex shrink-0 items-center gap-1.5">
          {connectors.map((connector) => (
            <ConnectorTile key={connector.id} connector={connector} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
