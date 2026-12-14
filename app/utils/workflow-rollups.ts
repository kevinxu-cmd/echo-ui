/**
 * Ordering and health for the Audit logs workflow index.
 *
 * Workflow runs used to be a flat feed of every run in the org, newest
 * first. At 44 runs across 7 workflows that list buried its own headline: one
 * workflow was failing 11 times out of 12, and reading that took scanning
 * every row and tallying by hand. The index states it on the first screen.
 *
 * Two sections rather than one sorted list, because "needs attention" and
 * "recently active" are different questions and a single sort key cannot
 * answer both: sort by failures and a healthy workflow that just ran drops off
 * the top; sort by recency and a workflow that has been failing all week sinks
 * out of sight. Splitting them lets each section sort by what it is for.
 *
 * Everything here is pure so it can be tested without a DOM.
 */

import type { WorkflowRunRollup } from "~/lib/workflows.mappers";
import {
  columnLabels,
  type CsvColumn,
  type CsvExportContext,
  type ExportTable,
} from "~/utils/csv";
import { formatExportDateTime } from "~/utils/time-zones";

/**
 * The run counts every aggregate on this page shares.
 *
 * A `WorkflowRunRollup` over a window and a `RunSeriesBucket` over one bucket
 * of that window carry exactly these fields under exactly these names, which
 * is what lets one definition of "failing" serve the headline and the line
 * drawn underneath it. Structural on purpose: the alternative is restating the
 * arithmetic per caller, and then a sixth status splits them silently.
 */
export type RunStatusCounts = {
  total: number;
  failed: number;
  running: number;
  waiting: number;
  cancelled: number;
  rejected: number;
  pending: number;
};

/** Runs that ended badly enough that somebody should look. `cancelled` counts:
 *  a person stopped it, which is a fact worth surfacing even though nothing
 *  broke. `rejected` counts too - a checkpoint turned the work down. */
export function troubledCount(counts: RunStatusCounts): number {
  return counts.failed + counts.cancelled + counts.rejected;
}

/** Runs that have not reached a verdict yet. Not trouble, but not health
 *  either - a workflow of nothing but pending runs has proved nothing. */
export function pendingCount(counts: RunStatusCounts): number {
  return counts.running + counts.waiting + counts.pending;
}

/**
 * Share of finished runs that failed, 0-1; null when nothing has finished.
 *
 * Denominated in FINISHED runs, not all runs: counting pending ones would let
 * a workflow look healthier simply by having been triggered again, which is
 * the opposite of what the number is for.
 *
 * This is the only place the rate is computed. The trend rail's per-bucket
 * line calls it with a series bucket, so the number a card claims and the
 * shape it draws can never come from two different definitions.
 */
export function failureRate(counts: RunStatusCounts): number | null {
  const finished = counts.total - pendingCount(counts);
  if (finished <= 0) return null;
  return troubledCount(counts) / finished;
}

/** A workflow needs attention when anything about it ended badly. Deliberately
 *  not a threshold: one failure in an audit trail is a thing to look at, and a
 *  "3% is fine" rule is a product decision nobody has made. */
export function needsAttention(rollup: WorkflowRunRollup): boolean {
  return troubledCount(rollup) > 0;
}

export type RollupSection = {
  key: "attention" | "healthy";
  rollups: WorkflowRunRollup[];
};

/** Most troubled first, then most recently active - the order someone opening
 *  an audit trail to triage would put them in. */
function byTrouble(a: WorkflowRunRollup, b: WorkflowRunRollup): number {
  const rateA = failureRate(a) ?? 0;
  const rateB = failureRate(b) ?? 0;
  if (rateA !== rateB) return rateB - rateA;
  if (troubledCount(a) !== troubledCount(b)) return troubledCount(b) - troubledCount(a);
  return (b.lastRunAt ?? 0) - (a.lastRunAt ?? 0);
}

/** Most recently active first: with nothing wrong, recency is the only thing
 *  left that a reader cares about. */
function byRecency(a: WorkflowRunRollup, b: WorkflowRunRollup): number {
  return (b.lastRunAt ?? 0) - (a.lastRunAt ?? 0);
}

/**
 * Split the index into its two sections, each sorted by what it is for.
 *
 * An empty section is dropped rather than rendered with a heading over
 * nothing: "NEEDS ATTENTION" above no rows reads like a loading failure, and
 * on a healthy org it is the most important thing on the page that there is
 * nothing there.
 */
export function rollupSections(rollups: readonly WorkflowRunRollup[]): RollupSection[] {
  const attention = rollups.filter(needsAttention).sort(byTrouble);
  const healthy = rollups.filter((r) => !needsAttention(r)).sort(byRecency);
  const sections: RollupSection[] = [];
  if (attention.length > 0) sections.push({ key: "attention", rollups: attention });
  if (healthy.length > 0) sections.push({ key: "healthy", rollups: healthy });
  return sections;
}

export type RollupCount = {
  key: "failed" | "cancelled" | "rejected" | "running" | "waiting" | "pending" | "succeeded";
  count: number;
};

/**
 * The counts worth printing on a row, worst first, zeroes dropped.
 *
 * A row that prints every status including the zeroes is six numbers to read
 * before you learn anything; a row that prints only what happened is one or
 * two. Order is severity, so the eye lands on the failures.
 */
export function rollupCounts(rollup: WorkflowRunRollup): RollupCount[] {
  return (
    [
      { key: "failed", count: rollup.failed },
      { key: "rejected", count: rollup.rejected },
      { key: "cancelled", count: rollup.cancelled },
      { key: "waiting", count: rollup.waiting },
      { key: "running", count: rollup.running },
      { key: "pending", count: rollup.pending },
      { key: "succeeded", count: rollup.succeeded },
    ] as RollupCount[]
  ).filter((entry) => entry.count > 0);
}

/** Totals across the index, for the KPI row when no workflow is open. */
export function rollupTotals(rollups: readonly WorkflowRunRollup[]): {
  workflows: number;
  runs: number;
  troubled: number;
  attention: number;
} {
  return {
    workflows: rollups.length,
    runs: rollups.reduce((n, r) => n + r.total, 0),
    troubled: rollups.reduce((n, r) => n + troubledCount(r), 0),
    attention: rollups.filter(needsAttention).length,
  };
}

const ROLLUPS_CSV_COLUMNS: readonly CsvColumn[] = [
  { key: "export.col.workflow", label: "Workflow" },
  { key: "export.col.workflowId", label: "Workflow ID" },
  { key: "export.col.runs", label: "Runs" },
  { key: "export.col.succeeded", label: "Succeeded" },
  { key: "export.col.failed", label: "Failed" },
  { key: "export.col.rejected", label: "Rejected" },
  { key: "export.col.cancelled", label: "Cancelled" },
  { key: "export.col.running", label: "Running" },
  { key: "export.col.waiting", label: "Waiting" },
  { key: "export.col.pending", label: "Pending" },
  { key: "export.col.medianDurationMs", label: "Median duration (ms)" },
  { key: "export.col.lastRun", label: "Last run" },
];

export function rollupsExportTable(
  rollups: readonly WorkflowRunRollup[],
  { t, timeZone }: CsvExportContext,
): ExportTable {
  const rows = rollups.map((rollup) => [
    rollup.workflowName ?? "",
    rollup.workflowId,
    rollup.total,
    rollup.succeeded,
    rollup.failed,
    rollup.rejected,
    rollup.cancelled,
    rollup.running,
    rollup.waiting,
    rollup.pending,
    rollup.medianDurationMs ?? "",
    formatExportDateTime(rollup.lastRunAt, timeZone),
  ]);
  return { columns: columnLabels(ROLLUPS_CSV_COLUMNS, t), rows };
}
