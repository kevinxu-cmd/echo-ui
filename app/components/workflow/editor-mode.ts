import { isTerminalRunStatus } from "~/lib/workflow-view";
import type { WorkflowRunStatus } from "~/lib/workflows.mappers";

import type { CanvasNodeKind } from "./canvas-model";

/** Canvas | Eval | Run editor mode, carried in the URL so mode survives reloads and deep links. */

export type WorkflowEditorMode = "canvas" | "eval" | "run";

export const WORKFLOW_EDITOR_MODE_PARAM = "mode";

/** Active run tab in Run mode - owned by the Run slice; the editor's shouldRevalidate ignores it too. */
export const WORKFLOW_EDITOR_RUN_PARAM = "run";

export const WORKFLOW_EDITOR_NODE_PARAM = "node";
export const WORKFLOW_EDITOR_VERSION_PARAM = "version";

type NodeIds = readonly { id: string }[];

export function linkedVersionToOpen(
  searchParams: URLSearchParams,
  headVersionId: string | null,
  versions: readonly { id: string }[],
): string | null {
  const versionId = searchParams.get(WORKFLOW_EDITOR_VERSION_PARAM)?.trim();
  if (!versionId || versionId === headVersionId) return null;
  return versions.some((v) => v.id === versionId) ? versionId : null;
}

export function liveRunToReopen(
  searchParams: URLSearchParams,
  activeRun: { id: string; status: WorkflowRunStatus } | null,
): string | null {
  if (activeRun == null || isTerminalRunStatus(activeRun.status)) return null;
  const deepLinked = [WORKFLOW_EDITOR_MODE_PARAM, WORKFLOW_EDITOR_VERSION_PARAM, WORKFLOW_EDITOR_NODE_PARAM].some((p) =>
    searchParams.has(p),
  );
  return deepLinked ? null : activeRun.id;
}

export function canvasNodeKindForId(
  graph: { triggers: NodeIds; agents: NodeIds; humans: NodeIds; fileUploads?: NodeIds | null },
  nodeId: string,
): CanvasNodeKind | null {
  if (graph.agents.some((n) => n.id === nodeId)) return "agent";
  if (graph.humans.some((n) => n.id === nodeId)) return "human";
  if ((graph.fileUploads ?? []).some((n) => n.id === nodeId)) return "file_upload";
  if (graph.triggers.some((n) => n.id === nodeId)) return "trigger";
  return null;
}

/**
 * Eval is built but hidden for now. It stays in the union - and `eval-mode.tsx`
 * stays wired up in the editor - so unhiding it means deleting it from this one
 * list. Hidden modes are unreachable from the switch AND from the URL, so a
 * stale `?mode=eval` link cannot strand anyone on a tab with no way back.
 */
const WORKFLOW_EDITOR_HIDDEN_MODES: readonly WorkflowEditorMode[] = ["eval"];

/** Modes the switch offers, in display order. */
export const WORKFLOW_EDITOR_VISIBLE_MODES: readonly WorkflowEditorMode[] = (
  ["canvas", "eval", "run"] as const
).filter((mode) => !WORKFLOW_EDITOR_HIDDEN_MODES.includes(mode));

/** Unknown, malformed, hidden, or absent values all resolve to the canonical "canvas". */
export function parseWorkflowEditorMode(searchParams: URLSearchParams): WorkflowEditorMode {
  const raw = searchParams.get(WORKFLOW_EDITOR_MODE_PARAM);
  return WORKFLOW_EDITOR_VISIBLE_MODES.find((mode) => mode === raw) ?? "canvas";
}
