import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import { ScrollFade } from "~/components/scroll-fade";
import { ProviderIcon } from "~/components/icons/provider-icon";
import { enabledActionCount, type McpEnabledState, type McpToolItem } from "./mcp-catalog";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export interface McpConnectedPanelProps {
  items: McpToolItem[];
  enabledState: McpEnabledState;
}

/** A tool the agent has something enabled for, with its enabled-action count. */
type EnabledToolRow = {
  tool: McpToolItem;
  /** Enabled action count for integration tools; null for built-ins/MCP. */
  actionCount: number | null;
};

/** Roll the flat enabled id list up to the tools it touches. */
function rollUpEnabledTools(items: McpToolItem[], enabledIds: string[]): EnabledToolRow[] {
  const rows: EnabledToolRow[] = [];
  for (const tool of items) {
    if (tool.actions.length > 0) {
      const count = enabledActionCount(tool, enabledIds);
      if (count > 0) rows.push({ tool, actionCount: count });
    } else if (enabledIds.includes(tool.id)) {
      rows.push({ tool, actionCount: null });
    }
  }
  return rows;
}

// ── Coming-soon affordances ───────────────────────────────────────────────────────

function ComingSoonCard({
  icon: Icon,
  title,
  description,
}: {
  icon: Lucide.LucideIcon;
  title: string;
  description: string;
}) {
  const { t } = useTranslation("common");
  return (
    <Tooltip label={t("agent.comingSoon", "Coming soon")}>
      <div
        aria-disabled="true"
        className="flex items-start gap-3 rounded-[10px] border border-solid border-dashed border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3 opacity-60"
      >
        <span
          className="flex size-7 shrink-0 items-center justify-center rounded-[7px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-disabled)]"
          aria-hidden
        >
          <Icon className="size-3.5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-small font-medium text-[var(--text-secondary)]">
              {title}
            </p>
            <span className="inline-flex items-center rounded-md shadow-elevation-0 border border-solid border-[var(--border-subtle)] px-[8px] py-[4px] text-[9px] font-semibold uppercase tracking-wide text-[var(--text-disabled)]">
              Soon
            </span>
          </div>
          <p className="mt-0.5 text-[11px] leading-[1.4] text-[var(--text-disabled)]">{description}</p>
        </div>
      </div>
    </Tooltip>
  );
}

// ── Connected tool row ────────────────────────────────────────────────────────────
// Credential configuration lives on the Connections page (org admins); this
// panel only lists what the agent has enabled.

function ConnectedRow({
  tool,
  actionCount,
  onDisable,
}: {
  tool: McpToolItem;
  actionCount: number | null;
  onDisable: (toolId: string) => void;
}) {
  const { t } = useTranslation("common");
  return (
    <div className="rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      <div className="flex items-center gap-2.5 px-2.5 py-2">
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-[var(--accent-orange)]/10 text-[var(--accent-orange)]"
          aria-hidden
        >
          <ProviderIcon slug={tool.connectionProvider ?? tool.id} size={14} className="size-3.5" />
        </span>
        <Tooltip label={tool.name}>
          <span
            className="min-w-0 flex-1 truncate text-small font-medium text-[var(--text-primary)]"
          >
            {tool.name}
          </span>
        </Tooltip>
        {actionCount != null ? (
          <span className="shrink-0 rounded-md shadow-elevation-0 bg-[var(--accent-orange-tint)] px-[8px] py-[4px] text-caption font-medium text-[var(--accent-orange)]">
            {actionCount} {actionCount === 1 ? t("agent.action", "action") : t("agent.actions", "actions")}
          </span>
        ) : null}
        <Tooltip label={t("agent.removeFromAgent", "Remove from this agent")}>
          <button
            type="button"
            aria-label={t("agent.removeTool", { name: tool.name, defaultValue: "Remove {{name}}" })}
            onClick={() => onDisable(tool.id)}
            className="shrink-0 rounded-[5px] p-0.5 text-[var(--text-disabled)] transition-colors duration-fast ease-standard hover:bg-[var(--accent-red-tint)] hover:text-[var(--accent-red)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-orange)]"
          >
            <Lucide.X className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}

// ── McpConnectedPanel ─────────────────────────────────────────────────────────────

export function McpConnectedPanel({ items, enabledState }: McpConnectedPanelProps) {
  const { t } = useTranslation("common");
  const { enabledTools, disable, setToolIds } = enabledState;
  const enabledIds = useMemo(() => enabledTools.map((e) => e.toolId), [enabledTools]);
  const enabledRows = useMemo(() => rollUpEnabledTools(items, enabledIds), [items, enabledIds]);

  /** Remove a tool entirely — strip every action id. */
  const disableTool = (tool: McpToolItem) => {
    if (tool.actions.length === 0) {
      disable(tool.id);
      return;
    }
    const actionIds = new Set(tool.actions.map((a) => a.id));
    setToolIds(enabledIds.filter((id) => !actionIds.has(id)));
  };

  return (
    <ScrollFade className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">
      {/* ── Connected to this agent ── */}
      <section aria-labelledby="mcp-connected-heading">
        <div className="mb-2 flex items-center gap-1.5">
          <Lucide.Link className="size-3.5 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
          <h3
            id="mcp-connected-heading"
            className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
          >
            {t("agent.connectedToAgent", "Connected to this agent")}
          </h3>
          {enabledRows.length > 0 ? (
            <span className="ml-auto text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
              {enabledRows.length}
            </span>
          ) : null}
        </div>

        {enabledRows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-[10px] border border-dashed border-[var(--border-subtle)] py-6 text-center">
            <Lucide.Unplug
              className="size-5 text-[var(--text-disabled)]"
              strokeWidth={1.5}
              aria-hidden
            />
            <p className="px-3 text-small leading-[1.45] text-[var(--text-disabled)]">
              {t("agent.enableToolsHint", "Enable tools from the catalog to connect them to this agent.")}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {enabledRows.map((row) => (
              <ConnectedRow
                key={row.tool.id}
                tool={row.tool}
                actionCount={row.actionCount}
                onDisable={() => disableTool(row.tool)}
              />
            ))}
          </div>
        )}
      </section>

      {/* ── Divider ── */}
      <div className="h-px w-full shrink-0 bg-[var(--bg-tertiary)]" role="separator" aria-hidden />

      {/* ── Roadmap / coming-soon affordances ── */}
      <section aria-labelledby="mcp-roadmap-heading">
        <div className="mb-2 flex items-center gap-1.5">
          <Lucide.Sparkles className="size-3.5 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
          <h3
            id="mcp-roadmap-heading"
            className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
          >
            {t("agent.onTheRoadmap", "On the roadmap")}
          </h3>
        </div>
        <div className="flex flex-col gap-2">
          <ComingSoonCard
            icon={Lucide.LayoutTemplate}
            title={t("agent.customInterface", "Custom interface")}
            description={t("agent.customInterfaceDesc", "Edit the presented UI for this agent - custom input fields, output widgets, and branding.")}
          />
          <ComingSoonCard
            icon={Lucide.Workflow}
            title={t("agent.workflowNodes", "Workflow nodes")}
            description={t("agent.workflowNodesDesc", "Use this agent as a composable node inside a multi-agent workflow or automation.")}
          />
        </div>
      </section>
    </ScrollFade>
  );
}
