/**
 * Pure model for run-to-run compare (design doc section 3.4): baseline vs
 * against as summary rows (verdict, version, model, machine time, cost with a
 * percentage delta, tokens) and per-node rows aligned across both runs.
 *
 * Tint discipline follows the approved mockup: a per-node row is `diff` when
 * the two runs' statuses for that node diverge; among summary rows, verdict /
 * version / model tint on divergence and cost tints whenever a delta exists.
 * Machine time and tokens never tint - they differ on almost every pair, and a
 * tint that is always on says nothing.
 */

import type {
  RunDetail,
  RunStepDetail,
  WorkflowRunError,
  WorkflowRunStatus,
} from "~/lib/workflows.mappers";
import {
  formatCost,
  formatDurationMs,
  formatTokenCount,
  runNumberLabel,
  stepDisplayName,
} from "~/lib/workflow-view";
import { groupExecutionsByNode } from "~/lib/workflow-executions";
import { deriveRunVerdict, machineTimeMs, type RunVerdictKind } from "./run-verdict-logic";
import { tr } from "~/lib/tr";

export type CompareRunInput = {
  runId: string;
  detail: RunDetail | null;
  steps: RunStepDetail[];
  status: WorkflowRunStatus | null;
  runError: WorkflowRunError | null;
};

export type CompareCell = {
  value: string;
  muted?: string | null;
  /** Lifecycle chip beside the value; null renders a plain value. */
  status?: WorkflowRunStatus | null;
  /** Loop executions, rendered as an `N×` chip when > 1. */
  iterations?: number | null;
  delta?: { label: string; direction: "up" | "down" } | null;
};

export type CompareRow = {
  key: string;
  label: string;
  a: CompareCell;
  b: CompareCell;
  diff: boolean;
};

const VERDICT_SHORT: Record<RunVerdictKind, string> = {
  clean: "Clean",
  blocked: "Blocked",
  failed: "Failed",
  rejected: "Rejected",
  cancelled: "Cancelled",
  running: "Running",
  pending: "Queued",
};

function verdictShort(kind: RunVerdictKind): string {
  return tr(`workflow.compare.verdict.${kind}`, VERDICT_SHORT[kind]);
}

const VERDICT_CHIP_STATUS: Record<RunVerdictKind, WorkflowRunStatus> = {
  clean: "succeeded",
  blocked: "waiting",
  failed: "failed",
  rejected: "rejected",
  cancelled: "cancelled",
  running: "running",
  pending: "pending",
};

/** Percent delta of `b` against baseline `a`; null when either is unusable. */
export function costDelta(
  a: number | null | undefined,
  b: number | null | undefined,
): { label: string; direction: "up" | "down" } | null {
  if (a == null || b == null || a <= 0) return null;
  const pct = ((b - a) / a) * 100;
  if (Math.abs(pct) < 0.5) return null;
  const rounded = Math.round(pct);
  return {
    label: `${rounded > 0 ? "+" : ""}${rounded}%`,
    direction: rounded > 0 ? "up" : "down",
  };
}

/** Every execution's node in first-appearance order across both runs. */
function nodeOrder(a: readonly RunStepDetail[], b: readonly RunStepDetail[]): string[] {
  const order: string[] = [];
  const seen = new Set<string>();
  for (const step of [...a, ...b]) {
    if (seen.has(step.nodeId)) continue;
    seen.add(step.nodeId);
    order.push(step.nodeId);
  }
  return order;
}

/** One run's aggregate for a node: total span, total cost, iteration count,
 *  and the status that best summarizes it (worst state wins). */
function nodeCell(executions: readonly RunStepDetail[] | undefined): CompareCell & {
  aggregateStatus: WorkflowRunStatus | null;
} {
  if (executions == null || executions.length === 0) {
    return { value: tr("workflow.compare.notRun", "not run"), muted: null, status: null, aggregateStatus: null };
  }
  const spans = executions
    .map((step) => step.durationMs)
    .filter((ms): ms is number => ms != null && ms >= 0);
  const costs = executions
    .map((step) => step.cost)
    .filter((cost): cost is number => cost != null);
  const worst =
    executions.find((step) => step.status === "failed")?.status ??
    executions.find((step) => step.status === "waiting")?.status ??
    executions.find((step) => step.status === "running")?.status ??
    executions[executions.length - 1].status;
  return {
    value: formatDurationMs(spans.length > 0 ? spans.reduce((sum, ms) => sum + ms, 0) : null),
    muted: costs.length > 0 ? formatCost(costs.reduce((sum, cost) => sum + cost, 0)) : null,
    status: worst === "succeeded" ? null : worst,
    iterations: executions.length > 1 ? executions.length : null,
    aggregateStatus: worst,
  };
}

export function buildCompareSummary(
  a: CompareRunInput,
  b: CompareRunInput,
  versionLabels?: Record<string, string>,
): CompareRow[] {
  const versionLabel = (run: CompareRunInput) => versionLabels?.[run.runId] ?? "-";
  const versionA = versionLabel(a);
  const versionB = versionLabel(b);
  const verdictA = deriveRunVerdict(a.status ?? a.detail?.status ?? null, a.runError, a.steps);
  const verdictB = deriveRunVerdict(b.status ?? b.detail?.status ?? null, b.runError, b.steps);
  const delta = costDelta(a.detail?.totalCost, b.detail?.totalCost);
  return [
    {
      key: "verdict",
      label: tr("workflow.compare.row.verdict", "Verdict"),
      a: { value: verdictShort(verdictA.kind), status: VERDICT_CHIP_STATUS[verdictA.kind] },
      b: { value: verdictShort(verdictB.kind), status: VERDICT_CHIP_STATUS[verdictB.kind] },
      diff: verdictA.kind !== verdictB.kind,
    },
    ...(versionLabels != null
      ? [
          {
            key: "version",
            label: tr("workflow.compare.row.version", "Version"),
            a: { value: versionA, muted: runNumberLabel(a.detail?.runNumber) },
            b: { value: versionB, muted: runNumberLabel(b.detail?.runNumber) },
            diff: versionA !== "-" && versionB !== "-" && versionA !== versionB,
          },
        ]
      : []),
    {
      // Blocked on backend ask 6 (per-step model id); the row stays so the
      // comparison's shape is honest about what it cannot show yet.
      key: "model",
      label: tr("workflow.compare.row.model", "Model"),
      a: { value: tr("workflow.compare.notAvailable", "n/a"), muted: null },
      b: { value: tr("workflow.compare.notAvailable", "n/a"), muted: null },
      diff: false,
    },
    {
      key: "machine-time",
      label: tr("workflow.compare.row.machineTime", "Machine time"),
      a: { value: formatDurationMs(machineTimeMs(a.steps)) },
      b: { value: formatDurationMs(machineTimeMs(b.steps)) },
      diff: false,
    },
    {
      key: "cost",
      label: tr("workflow.compare.row.cost", "Cost"),
      a: { value: formatCost(a.detail?.totalCost) },
      b: { value: formatCost(b.detail?.totalCost), delta },
      diff: delta != null,
    },
    {
      key: "tokens",
      label: tr("workflow.compare.row.tokens", "Tokens"),
      a: { value: formatTokenCount(a.detail?.totalTokens) },
      b: { value: formatTokenCount(b.detail?.totalTokens) },
      diff: false,
    },
  ];
}

export function buildComparePerNode(
  a: CompareRunInput,
  b: CompareRunInput,
  labels: Record<string, string> = {},
): CompareRow[] {
  const byNodeA = groupExecutionsByNode(a.steps);
  const byNodeB = groupExecutionsByNode(b.steps);
  return nodeOrder(a.steps, b.steps).map((nodeId) => {
    const cellA = nodeCell(byNodeA.get(nodeId));
    const cellB = nodeCell(byNodeB.get(nodeId));
    const steps = [...(byNodeA.get(nodeId) ?? []), ...(byNodeB.get(nodeId) ?? [])];
    const label = stepDisplayName(
      { nodeType: steps[0]?.nodeType, agentName: steps.find((step) => step.agentName != null)?.agentName },
      labels[nodeId],
    );
    return {
      key: `node:${nodeId}`,
      label,
      a: cellA,
      b: cellB,
      diff: cellA.aggregateStatus !== cellB.aggregateStatus,
    };
  });
}
