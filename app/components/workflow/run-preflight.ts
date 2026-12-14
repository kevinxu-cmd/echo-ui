/**
 * Tier 1 of "Check workflow": the authoring problems a person can fix, phrased
 * with real node names and carrying a node reference so the panel can fly the
 * canvas to each one.
 *
 * This is NOT a client reimplementation of the engine's validator. That lives
 * in `apps/fastapi-app/app/workflow/validation.py` and is reached through the
 * editor's `validateDraft` intent, which decides the verdict. This tier only
 * makes the common cases legible, because the engine speaks in developer
 * strings ("nodes not reachable from trigger: 7f3a1c04-...") that name node ids
 * rather than the agents a user recognizes.
 *
 * When the two disagree, the backend wins.
 */


import { agentNumberMap, agentsMissingDraftRunInput, type CanvasGraph } from "./canvas-model";
import { findUnreachableNodes } from "./canvas-state";
import { tr } from "~/lib/tr";

/** Lifecycle of a "Check workflow" pass, from button press to verdict. */
export type PreflightState = "idle" | "checking" | "ready" | "issues";

export type PreflightIssueCode =
  | "empty_graph"
  | "no_trigger"
  | "trigger_no_type"
  | "trigger_kind_unsupported"
  | "trigger_config_incomplete"
  | "agent_not_linked"
  | "agent_missing_input"
  | "file_preset_missing"
  | "node_unreachable"
  | "edge_dangling"
  | "unsaved_changes"
  /** The auto-save a check runs first did not land, so there is nothing on the
   *  server to verify. Reported instead of a verdict — a pass on a definition
   *  the server never received is the failure mode this whole tier exists to
   *  prevent (Check says ready, Run says the version is not saved). */
  | "save_failed";

export type PreflightIssue = {
  code: PreflightIssueCode;
  message: string;
  /** The node to focus when this issue is clicked; null for graph-wide issues. */
  node: { kind: "trigger" | "agent" | "human" | "file_upload"; id: string } | null;
  /** Blocking issues stop a run; informational ones are context. */
  blocking: boolean;
};

/**
 * The only canvas trigger kinds that serialize to something the engine
 * accepts. `validate_definition` allows `cron`, `webhook`, `manual`, and
 * `file_upload`: `event` is explicitly disabled there (event ingress had no
 * auth for non-GitHub providers), and `api` is legacy. This catches a draft
 * that would otherwise only fail at run start. See canvas-serialize.ts.
 */
const RUNNABLE_TRIGGER_KINDS: ReadonlySet<string> = new Set([
  "schedule",
  "webhook",
  "manual",
  "file_upload",
]);

export function runPreflight(input: {
  graph: CanvasGraph;
  hasUnsavedChanges: boolean;
}): PreflightIssue[] {
  const { graph, hasUnsavedChanges } = input;
  const triggers = graph.triggers ?? [];
  const agents = graph.agents ?? [];
  const humans = graph.humans ?? [];
  const fileUploads = graph.fileUploads ?? [];
  const edges = graph.edges ?? [];

  const issues: PreflightIssue[] = [];
  const numbers = agentNumberMap(agents);
  const nameOf = (id: string, libraryName?: string) =>
    libraryName?.trim() || numbers[id] || tr("workflow.preflight.thisAgent", "This agent");

  if (agents.length === 0) {
    issues.push({
      code: "empty_graph",
      message: tr("workflow.preflight.emptyGraph", "This workflow needs at least one agent. Add an agent from the palette."),
      node: null,
      blocking: true,
    });
  }

  if (triggers.length === 0) {
    issues.push({
      code: "no_trigger",
      message: tr("workflow.preflight.noTrigger", "This workflow has no trigger, so nothing can start it."),
      node: null,
      blocking: true,
    });
  }

  for (const t of triggers) {
    const kinds = (t.definitions ?? [])
      .map((d) => d.triggerAddKind)
      .filter((k): k is NonNullable<typeof k> => k != null);
    if (kinds.length === 0) {
      issues.push({
        code: "trigger_no_type",
        message: tr(
          "workflow.preflight.triggerNoType",
          "This trigger has no type. Add a schedule, webhook, manual, or file upload.",
        ),
        node: { kind: "trigger", id: t.id },
        blocking: true,
      });
    } else if (!kinds.some((k) => RUNNABLE_TRIGGER_KINDS.has(k))) {
      issues.push({
        code: "trigger_kind_unsupported",
        message: tr(
          "workflow.preflight.triggerKindUnsupported",
          "This trigger kind cannot start a run yet. Use a schedule, webhook, manual, or file upload trigger.",
        ),
        node: { kind: "trigger", id: t.id },
        blocking: true,
      });
    }

    for (const def of t.definitions ?? []) {
      if (def.triggerAddKind === "schedule" && !def.cronExpression?.trim()) {
        issues.push({
          code: "trigger_config_incomplete",
          message: tr(
            "workflow.preflight.triggerConfigIncomplete",
            "This schedule trigger has no cron expression configured.",
          ),
          node: { kind: "trigger", id: t.id },
          blocking: true,
        });
      }
    }
  }

  const allNodeIds = new Set([
    ...triggers.map((t) => t.id),
    ...agents.map((a) => a.id),
    ...humans.map((h) => h.id),
    ...fileUploads.map((f) => f.id),
  ]);
  for (const e of edges) {
    if (!allNodeIds.has(e.fromId) || !allNodeIds.has(e.toId)) {
      issues.push({
        code: "edge_dangling",
        message: tr("workflow.preflight.edgeDangling", "A connection references a node that no longer exists."),
        node: null,
        blocking: true,
      });
      break;
    }
  }

  for (const a of agents) {
    if (a.assigned === true && (a.libraryName?.trim()?.length ?? 0) > 0) continue;
    issues.push({
      code: "agent_not_linked",
      message: tr("workflow.preflight.agentNotLinked", "{{name}} has no agent selected. Pick one in its panel.", {
        name: nameOf(a.id, a.libraryName),
      }),
      node: { kind: "agent", id: a.id },
      blocking: true,
    });
  }

  for (const a of agentsMissingDraftRunInput(graph)) {
    issues.push({
      code: "agent_missing_input",
      message: tr(
        "workflow.preflight.agentMissingInput",
        "{{name}} needs an Input, or it receives an empty message.",
        { name: nameOf(a.id, a.libraryName) },
      ),
      node: { kind: "agent", id: a.id },
      blocking: true,
    });
  }

  for (const f of fileUploads) {
    if (!f.preset || (f.download ? f.destination : f.source)) continue;
    issues.push({
      code: "file_preset_missing",
      message: f.download
        ? tr("workflow.preflight.fileSaveNoFolder", "Download to destination has no folder. Choose one in its panel.")
        : tr("workflow.preflight.fileUploadNoFile", "Upload from source has no file. Choose one in its panel."),
      node: { kind: "file_upload", id: f.id },
      blocking: true,
    });
  }

  // With no trigger, every node is trivially unreachable and would repeat the
  // "no trigger" issue once per node. Report the cause, not the symptom.
  const unreachable =
    triggers.length === 0
      ? { agentIds: [], humanIds: [], fileUploadIds: [] }
      : findUnreachableNodes(triggers, agents, humans, fileUploads, edges);
  for (const id of unreachable.agentIds) {
    const label = nameOf(id, agents.find((a) => a.id === id)?.libraryName);
    issues.push({
      code: "node_unreachable",
      message: tr(
        "workflow.preflight.agentUnreachable",
        "{{name}} is not connected to the trigger, so it will never run.",
        { name: label },
      ),
      node: { kind: "agent", id },
      blocking: true,
    });
  }
  for (const id of unreachable.humanIds) {
    issues.push({
      code: "node_unreachable",
      message: tr(
        "workflow.preflight.checkpointUnreachable",
        "This checkpoint is not connected to the trigger, so it will never run.",
      ),
      node: { kind: "human", id },
      blocking: true,
    });
  }
  for (const id of unreachable.fileUploadIds) {
    issues.push({
      code: "node_unreachable",
      message: tr(
        "workflow.preflight.fileUploadUnreachable",
        "This file upload is not connected to the trigger, so it will never run.",
      ),
      node: { kind: "file_upload", id },
      blocking: true,
    });
  }

  if (hasUnsavedChanges) {
    issues.push({
      code: "unsaved_changes",
      message: tr(
        "workflow.preflight.unsavedChanges",
        "You have unsaved changes. This check covers the graph as it is on screen.",
      ),
      node: null,
      blocking: false,
    });
  }

  return issues;
}

/** True when nothing blocks a run. Informational issues do not count. */
export function preflightPasses(issues: PreflightIssue[]): boolean {
  return !issues.some((i) => i.blocking);
}
