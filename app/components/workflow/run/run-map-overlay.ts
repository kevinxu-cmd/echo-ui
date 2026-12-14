/**
 * Pure overlay derivation for the Run-mode execution map. Overlays are computed
 * from run steps against the run's own version graph; the canvas host consumes
 * them through optional props and never reads run state itself.
 *
 * Visual contract (research-locked, do not "fix"): pending / skipped /
 * cancelled render as three DISTINCT greys; waiting is amber and must never
 * resemble skipped; rejected is amber-family terminal, never red.
 */

import { groupExecutionsByNode } from "~/lib/workflow-executions";
import { isTerminalRunStatus } from "~/lib/workflow-view";
import type { RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";

export type RunNodeOverlay =
  | { kind: "pending" }
  | { kind: "skipped"; reason: "condition" | "unreached" }
  | { kind: "running"; startedAt: number | null }
  | { kind: "succeeded" }
  | { kind: "failed" }
  | { kind: "waiting" }
  | { kind: "cancelled" }
  | { kind: "rejected" };

export type RunEdgeOverlay = {
  /** The run actually traversed this edge (or is about to - see fallback below). */
  taken: boolean;
  /** Target node is executing right now; animates motion-safe only. */
  active: boolean;
};

export type RunEdgeRef = { id: string; source: string; target: string };

/** Alarm states outrank progress states; succeeded/pending fall through to latest-wins. */
const DISPLAY_PRECEDENCE = ["failed", "waiting", "running", "rejected", "cancelled"] as const;

function overlayForExecutions(executions: readonly RunStepDetail[]): RunNodeOverlay {
  for (const status of DISPLAY_PRECEDENCE) {
    if (!executions.some((e) => e.status === status)) continue;
    if (status !== "running") return { kind: status };
    let startedAt: number | null = null;
    for (const e of executions) {
      if (e.status !== "running" || e.startedAt == null) continue;
      if (startedAt == null || e.startedAt < startedAt) startedAt = e.startedAt;
    }
    return { kind: "running", startedAt };
  }
  // Only succeeded/pending remain; the latest execution wins so loop nodes
  // reflect their newest iteration rather than a stale earlier one.
  const latest = executions[executions.length - 1];
  return { kind: latest.status === "succeeded" ? "succeeded" : "pending" };
}

/**
 * Per-node display state for the execution map. Skipped is derived, not
 * persisted: a graph node with zero executions is skipped once the run is
 * terminal, and still pending while the run is live (incl. `waiting`).
 * The reason keeps the tooltip honest: only a run that finished cleanly can
 * claim "route not taken" - a failed/cancelled/rejected run simply never
 * reached the node.
 */
export function deriveNodeOverlays(
  steps: readonly RunStepDetail[],
  graphNodeIds: readonly string[],
  runStatus: WorkflowRunStatus,
): Map<string, RunNodeOverlay> {
  const byNode = groupExecutionsByNode(steps);
  const unexecuted: RunNodeOverlay = isTerminalRunStatus(runStatus)
    ? { kind: "skipped", reason: runStatus === "succeeded" ? "condition" : "unreached" }
    : { kind: "pending" };
  const overlays = new Map<string, RunNodeOverlay>();
  for (const nodeId of graphNodeIds) {
    const executions = byNode.get(nodeId);
    overlays.set(nodeId, executions?.length ? overlayForExecutions(executions) : unexecuted);
  }
  // Executed nodes missing from the graph (definition drift) still get an
  // overlay so console/selection linkage cannot dead-end.
  for (const [nodeId, executions] of byNode) {
    if (!overlays.has(nodeId)) overlays.set(nodeId, overlayForExecutions(executions));
  }
  return overlays;
}

/**
 * Per-edge display state. A condition step's `routedTo` lists the chosen target
 * nodes, so when the source node is a condition with routing data recorded, that
 * decides `taken` outright - a target reached through some other path must not
 * light up an untaken route. Endpoint existence (both ends executed) is
 * the fallback only when routing data is absent, which in practice is the live
 * SSE window: `step_update` omits `routed_to` until the terminal refetch.
 */
export function deriveEdgeOverlays(
  edges: readonly RunEdgeRef[],
  stepsByNode: ReadonlyMap<string, readonly RunStepDetail[]>,
  runStatus: WorkflowRunStatus,
): Map<string, RunEdgeOverlay> {
  const live = !isTerminalRunStatus(runStatus);
  const overlays = new Map<string, RunEdgeOverlay>();
  for (const edge of edges) {
    const sourceSteps = stepsByNode.get(edge.source) ?? [];
    const targetSteps = stepsByNode.get(edge.target) ?? [];
    const routed = sourceSteps.filter((s) => s.nodeType === "condition" && s.routedTo != null);
    const taken =
      routed.length > 0
        ? routed.some((s) => s.routedTo!.includes(edge.target))
        : sourceSteps.length > 0 && targetSteps.length > 0;
    const active = live && taken && targetSteps.some((s) => s.status === "running");
    overlays.set(edge.id, { taken, active });
  }
  return overlays;
}

/** "xN" badge counts - distinct loop iterations per node; nodes without loop executions are omitted. */
export function deriveIterationBadges(
  stepsByNode: ReadonlyMap<string, readonly RunStepDetail[]>,
): Map<string, number> {
  const badges = new Map<string, number>();
  for (const [nodeId, executions] of stepsByNode) {
    const iterations = new Set<number>();
    for (const e of executions) {
      if (e.loopIndex != null) iterations.add(e.loopIndex);
    }
    if (iterations.size > 0) badges.set(nodeId, iterations.size);
  }
  return badges;
}
