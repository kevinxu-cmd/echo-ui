/**
 * Pure execution-model helpers for Run mode. An execution is one engine pass
 * over a node, keyed (runId, nodeId, loopIndex) - loops yield one execution per
 * iteration. `attempt` is display-only: the engine mutates the step row in
 * place on retry, so attempts never become separate executions.
 */

import type { RunStepDetail } from "~/lib/workflows.mappers";

export type ExecutionRef = {
  runId: string;
  nodeId: string;
  /** Loop iteration ordinal; null for an execution outside any loop body. */
  iteration: number | null;
};

export function executionRef(runId: string, step: Pick<RunStepDetail, "nodeId" | "loopIndex">): ExecutionRef {
  return { runId, nodeId: step.nodeId, iteration: step.loopIndex };
}

/** startedAt asc with nulls last, then loopIndex asc (null = loop container, before iteration 0). */
function compareExecutions(a: RunStepDetail, b: RunStepDetail): number {
  if (a.startedAt !== b.startedAt) {
    if (a.startedAt == null) return 1;
    if (b.startedAt == null) return -1;
    return a.startedAt - b.startedAt;
  }
  return (a.loopIndex ?? -1) - (b.loopIndex ?? -1);
}

/**
 * Group a run's steps into per-node execution lists, ordered oldest-first
 * (stable on full ties, so SSE arrival order breaks the remaining ties).
 * Node keys keep first-seen order from `steps`.
 */
export function groupExecutionsByNode(steps: readonly RunStepDetail[]): Map<string, RunStepDetail[]> {
  const byNode = new Map<string, RunStepDetail[]>();
  for (const step of steps) {
    const bucket = byNode.get(step.nodeId);
    if (bucket) bucket.push(step);
    else byNode.set(step.nodeId, [step]);
  }
  for (const bucket of byNode.values()) bucket.sort(compareExecutions);
  return byNode;
}
