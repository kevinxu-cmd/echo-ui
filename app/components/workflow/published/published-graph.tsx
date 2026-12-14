/**
 * Published Graph page: the spine and the read-only graph side by side, filling
 * the viewport (design doc section 2.3, where this page is still called "How it
 * works"). The spine is the scannable inventory - every stage top to bottom, one
 * row per node - and the graph is the topology. Selection is shared: picking a
 * node in either highlights it in the other.
 *
 * Nodes open expanded here. This page is read, not driven: someone deciding
 * whether to use a workflow wants what each node actually does, and making them
 * click every card to find out turns the content into a disclosure. Expanded
 * cards are taller than placement guarantees, so the graph compacts its spacing
 * to keep them apart - the same trade the run screens make.
 *
 * Rows name the agent, never its individual tools: a connector carries a dozen
 * actions, and listing them turns a stage index into a registry dump.
 */

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronsLeft } from "lucide-react";

import { WorkflowGraphView, workflowTriggerPrimaryLabel } from "~/components/workflow/canvas";
import type {
  AgentPickerOption,
  CanvasGraph,
  CanvasNodeKind,
} from "~/components/workflow/canvas-model";
import { WorkflowSpine } from "~/components/workflow/workflow-spine";
import {
  buildWorkflowSpine,
  type SpineEntry,
} from "~/components/workflow/workflow-spine-model";
import type { ToolAgent } from "~/lib/workflows.mappers";
import { cn } from "~/utils/cn";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/** Host labels for the spine: library agent names and configured trigger
 *  titles; everything else falls back to the model's own naming (Agent_N,
 *  Checkpoint). */
export function spineLabelsFor(graph: CanvasGraph): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const trigger of graph.triggers) {
    const label = workflowTriggerPrimaryLabel(trigger);
    if (label) labels[trigger.id] = label;
  }
  for (const agent of graph.agents) {
    if (agent.libraryName) labels[agent.id] = agent.libraryName;
  }
  return labels;
}

/** "9 nodes · 8 agents · 6 tools · 1 approval · runs up to 4 steps at once" -
 *  the shape stated in words (design doc section 2.3). */
export function shapeSummaryLine(
  entries: readonly SpineEntry[],
  t: (key: string, fallback: string, opts?: Record<string, unknown>) => string,
  counts: { nodes: number; agents: number; tools: number; approvals: number },
): string {
  const parts = [
    `${counts.nodes} ${counts.nodes === 1 ? t("workflow.nodeLabel_one", "node") : t("workflow.nodeLabel_other", "nodes")}`,
    `${counts.agents} ${counts.agents === 1 ? "agent" : "agents"}`,
  ];
  if (counts.tools > 0) parts.push(`${counts.tools} ${counts.tools === 1 ? t("workflow.toolLabel_one", "tool") : t("workflow.toolLabel_other", "tools")}`);
  if (counts.approvals > 0) {
    parts.push(`${counts.approvals} ${counts.approvals === 1 ? t("workflow.approvalLabel_one", "approval") : t("workflow.approvalLabel_other", "approvals")}`);
  }
  const maxParallel = entries.reduce(
    (max, entry) => (entry.type === "group" ? Math.max(max, entry.children.length) : max),
    0,
  );
  parts.push(maxParallel >= 2 ? t("workflow.runsUpToSteps", "runs up to {{count}} steps at once", { count: maxParallel }) : t("workflow.fullySequential", "fully sequential"));
  return parts.join(" · ");
}

export function PublishedGraph({
  graph,
  toolCount,
  agentOptions,
  toolAgents,
  connectedProviders,
}: {
  graph: CanvasGraph;
  /** Distinct tool count from the Overview derivation - one source of truth. */
  toolCount: number;
  agentOptions?: AgentPickerOption[];
  toolAgents?: ToolAgent[];
  connectedProviders?: string[] | null;
}) {
  const { t } = useTranslation("common");
  const [selected, setSelected] = useState<{ kind: CanvasNodeKind; id: string } | null>(null);
  const [spineCollapsed, setSpineCollapsed] = useState(false);

  const labels = useMemo(() => spineLabelsFor(graph), [graph]);
  const entries = useMemo(() => buildWorkflowSpine(graph, { labels }), [graph, labels]);
  const summary = useMemo(
    () =>
      shapeSummaryLine(entries, t, {
        nodes:
          graph.triggers.length + graph.agents.length + (graph.humans?.length ?? 0) + (graph.fileUploads?.length ?? 0),
        agents: graph.agents.length,
        tools: toolCount,
        approvals: (graph.humans?.length ?? 0) + (graph.fileUploads?.length ?? 0),
      }),
    [entries, t, graph, toolCount],
  );

  function toggleSelect(kind: CanvasNodeKind, id: string) {
    setSelected((prev) => (prev?.id === id && prev.kind === kind ? null : { kind, id }));
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
      <div className="flex items-baseline gap-2 px-1">
        <h3 className="text-[12px] font-bold uppercase tracking-[0.07em] text-[var(--text-muted)]">
          {t("workflow.graph", "Graph")}
        </h3>
        <span className="text-[11.5px] font-medium text-[var(--text-muted)] tabular-nums">
          {summary}
        </span>
      </div>
      <div
        className={cn(
          "grid min-h-0 min-w-0 flex-1 overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)]",
          spineCollapsed ? "grid-cols-[1fr]" : "grid-cols-[var(--sidebar-width)_1fr]",
        )}
      >
        {/* Collapsed renders nothing; the expand button lives in the graph's
            toolbar, the same trade the editor's palette makes. */}
        {spineCollapsed ? null : (
          <div className="flex min-h-0 flex-col border-r border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
            <div className="flex items-center gap-1 pb-1.5 pl-3 pr-1.5 pt-2.5">
              <p className="min-w-0 flex-1 truncate text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                {t("workflow.spineStages", "Spine · stages")}
              </p>
              <Tooltip label={t("workflow.collapseSpine", "Collapse spine")}>
                <button
                  type="button"
                  onClick={() => setSpineCollapsed(true)}
                  aria-label={t("workflow.collapseSpine", "Collapse spine")}
                  className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  <ChevronsLeft className="size-3.5" strokeWidth={2} aria-hidden />
                </button>
              </Tooltip>
            </div>
            <WorkflowSpine
              entries={entries}
              selectedNodeId={selected?.id ?? null}
              onSelectNode={(nodeId, kind) => toggleSelect(kind, nodeId)}
              className="min-h-0 flex-1 px-1.5 pb-2"
            />
          </div>
        )}
        <div className="relative min-h-0 min-w-0">
          <WorkflowGraphView
            className="absolute inset-0"
            compactSpacing
            triggers={graph.triggers ?? []}
            agents={graph.agents ?? []}
            humans={graph.humans ?? []}
            fileUploads={graph.fileUploads ?? []}
            edges={graph.edges ?? []}
            agentOptions={agentOptions}
            toolAgents={toolAgents}
            connectedProviders={connectedProviders}
            selected={selected}
            onSelectNode={toggleSelect}
            onExpandPanel={spineCollapsed ? () => setSpineCollapsed(false) : undefined}
            expandPanelLabel={t("workflow.expandSpine", "Expand spine")}
          />
        </div>
      </div>
    </div>
  );
}
