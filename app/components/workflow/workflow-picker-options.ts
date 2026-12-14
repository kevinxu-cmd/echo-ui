/**
 * Pure builders for the workflow inspector agent pickers - shared by the canvas
 * (`WorkflowCanvas` / `WorkflowGraphView` memos) and the editor route (panel-host
 * inspector composition). Keep these dependency-free of canvas.tsx: the arrow of
 * dependency is `canvas.tsx -> workflow-picker-options.ts`, never the reverse.
 */
import { Blocks, Bot, Clock4, LineChart, type LucideIcon } from "lucide-react";

import { toolAgentIconSlug } from "~/components/workflow/palette-model";
import { normalizeAgentIconColor, resolveAgentLucideIcon } from "~/utils/agent-icons";
import type {
  AgentPickerOption,
  WorkflowLibraryAgentOption,
} from "~/components/workflow/canvas-model";
import type { ToolAgent } from "~/lib/workflows.mappers";
import { tr } from "~/lib/tr";

/** Canvas-node / inspector icon for a library agent (Figma domain icons for known presets). */
export function workflowPresetLibraryIcon(label: string): LucideIcon {
  if (label === "Reconciliation") return LineChart;
  if (label === "Late Payment Contact") return Clock4;
  return Bot;
}

/** Agent-library picker options - the "My Agents" inspector group. */
export function buildWorkflowLibraryOptions(
  agentOptions: AgentPickerOption[] | undefined,
): WorkflowLibraryAgentOption[] {
  if (!agentOptions || agentOptions.length === 0) return [];
  return agentOptions.map((o) => ({
    id: o.id,
    label: o.label,
    description: o.description ?? tr("workflow.picker.agentFromLibrary", "Agent from your library"),
    detail:
      o.description ??
      tr("workflow.agentRunsPlaybook", 'This agent runs the "{{label}}" playbook from your library.', {
        label: o.label,
      }),
    Icon: resolveAgentLucideIcon(o.icon) ?? workflowPresetLibraryIcon(o.label),
    // Always tinted like agent-setting's AgentIconBadge (defaults to the pink swatch).
    iconColor: normalizeAgentIconColor(o.color),
    model: o.model,
    systemPrompt: o.systemPrompt,
    sourceDraftId: o.sourceDraftId,
    publishedAt: o.publishedAt,
    ownedByUser: o.ownedByUser,
    versionTitle: o.versionTitle,
    card: o.card,
  }));
}

/** Tool agent templates as picker options - the "Connected Agents" inspector group. */
export function buildIntegrationOptions(
  toolAgents: ToolAgent[] | undefined,
): WorkflowLibraryAgentOption[] {
  return (toolAgents ?? []).map((ta) => ({
    id: ta.id,
    label: ta.name,
    description: tr("workflow.picker.toolAgentTools", {
      count: ta.toolIds.length,
      defaultValue: ta.toolIds.length === 1 ? "Tool Agent · {{count}} tool" : "Tool Agent · {{count}} tools",
    }),
    detail: ta.description,
    Icon: Blocks,
    providerIconSlug: toolAgentIconSlug(ta),
    systemPrompt: ta.systemPrompt || undefined,
  }));
}

/** One lookup for everything tool-agent: node badges, inspector tool list (v2 §4/§5). */
export function buildToolAgentInfoById(
  toolAgents: ToolAgent[] | undefined,
): Map<string, { toolAgent: ToolAgent; iconSlug: string; bundle: boolean }> {
  const map = new Map<string, { toolAgent: ToolAgent; iconSlug: string; bundle: boolean }>();
  for (const ta of toolAgents ?? []) {
    map.set(ta.id, {
      toolAgent: ta,
      iconSlug: toolAgentIconSlug(ta),
      bundle: ta.providers.length > 1,
    });
  }
  return map;
}
