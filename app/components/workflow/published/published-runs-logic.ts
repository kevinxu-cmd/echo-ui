import {
  type RunDetail,
  type RunSummary,
  type WorkflowRunStatus,
  type WorkflowTriggerType,
} from "~/lib/workflows.mappers";
import {
  isTerminalRunStatus,
  redactApprovalEnvelope,
  redactRunAction,
  redactRunEvents,
} from "~/lib/workflow-view";
import {
  columnLabels,
  type CsvColumn,
  type CsvExportContext,
  type ExportTable,
} from "~/utils/csv";
import { formatExportDateTime } from "~/utils/time-zones";
import { mean, percentile } from "./published-overview-logic";

// ─────────────────────────────────────────────────────────────────────────────
// Payload visibility
// ─────────────────────────────────────────────────────────────────────────────

export function canSeeRunPayloads(
  run: { createdBy: string },
  viewerId: string | null,
  canWrite: boolean,
): boolean {
  if (canWrite) return true;
  return viewerId != null && viewerId !== "" && run.createdBy === viewerId;
}

export function redactRunSummary(run: RunSummary): RunSummary {
  return run.input == null ? run : { ...run, input: null };
}

export function redactRunSummaries(
  runs: readonly RunSummary[],
  viewerId: string | null,
  canWrite: boolean,
): RunSummary[] {
  return runs.map((run) =>
    canSeeRunPayloads(run, viewerId, canWrite) ? run : redactRunSummary(run),
  );
}

/**
 * The full server-side decision for a run-detail read on the published page.
 *
 * `runId` reaches the action from the URL (`?run=`), so the run must be bound
 * to the page's own workflow BEFORE the workflow's `canWrite` is applied to it:
 * an editor of workflow A must not receive workflow B's payloads by asking for
 * one of its runs. A foreign run is "not-found" rather than redacted, because
 * it does not belong on this page at all.
 */
export function resolveRunDetailAccess(
  run: Pick<RunDetail, "workflowId" | "createdBy">,
  routeWorkflowId: string | null,
  viewerId: string | null,
  canWrite: boolean,
): "not-found" | "full" | "redacted" {
  if (!routeWorkflowId || run.workflowId !== routeWorkflowId) return "not-found";
  return canSeeRunPayloads(run, viewerId, canWrite) ? "full" : "redacted";
}

/**
 * Strip every payload from a run detail: run input/output plus each step's
 * inputData/outputData. A decided checkpoint's outputData is the exception:
 * its decision record `{decision, comment, decided_by}` is governance, not
 * payload, so it survives as a redacted envelope (`upstream_input` dropped) -
 * without it the Governance surfaces are empty for exactly the audience
 * redaction serves. Run `events` survive as governance records too, minus the
 * one meta key that is payload rather than metadata: `step_attempt_failed`
 * carries the raw exception text, which routinely quotes the request that
 * failed.
 */
export function redactRunDetail(run: RunDetail): RunDetail {
  return {
    ...run,
    input: null,
    output: null,
    steps: run.steps.map((step) => {
      const outputData =
        step.nodeType === "checkpoint" ? redactApprovalEnvelope(step.outputData) : null;
      return step.inputData == null && step.outputData === outputData
        ? step
        : { ...step, inputData: null, outputData };
    }),
    events: redactRunEvents(run.events),
    // Design doc 8c, the locked rule: the FACT of a tool call is metadata and
    // survives redaction exactly as a governance decision does; only its
    // arguments and output are payload.
    actions: run.actions.map(redactRunAction),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Filters
// ─────────────────────────────────────────────────────────────────────────────

export type RunsDateRange = "24h" | "7d" | "30d" | "all";

export type RunsFilter = {
  status: WorkflowRunStatus | "all";
  trigger: WorkflowTriggerType | "all";
  range: RunsDateRange;
  query: string;
};

export const DEFAULT_RUNS_FILTER: RunsFilter = {
  status: "all",
  trigger: "all",
  range: "all",
  query: "",
};

const RANGE_MS: Record<Exclude<RunsDateRange, "all">, number> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

function runMatchesQuery(run: RunSummary, query: string): boolean {
  const haystack = [
    run.id,
    run.createdByName ?? "",
    run.runNumber != null ? `run ${run.runNumber}` : "",
    run.status,
    run.triggerType,
    run.workflowName ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

export function filterRuns(
  runs: readonly RunSummary[],
  filter: RunsFilter,
  nowMs: number,
): RunSummary[] {
  const query = filter.query.trim().toLowerCase();
  const cutoff = filter.range === "all" ? null : nowMs - RANGE_MS[filter.range];
  return runs.filter((run) => {
    if (filter.status !== "all" && run.status !== filter.status) return false;
    if (filter.trigger !== "all" && run.triggerType !== filter.trigger) return false;
    if (cutoff != null && run.createdAt < cutoff) return false;
    if (query && !runMatchesQuery(run, query)) return false;
    return true;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Tiles
// ─────────────────────────────────────────────────────────────────────────────

export type RunsTiles = {
  /** Terminal runs in the window the rate/duration figures describe. */
  sampleSize: number;
  successRate: number | null;
  medianDurationMs: number | null;
  p95DurationMs: number | null;
  /** Runs waiting on a human right now. */
  needsAttention: number;
};

export function deriveRunsTiles(runs: readonly RunSummary[]): RunsTiles {
  const terminal = runs.filter((run) => isTerminalRunStatus(run.status));
  const durations = terminal
    .map((run) => run.durationMs)
    .filter((ms): ms is number => ms != null && ms >= 0)
    .sort((a, b) => a - b);
  return {
    sampleSize: terminal.length,
    successRate:
      terminal.length > 0
        ? terminal.filter((run) => run.status === "succeeded").length / terminal.length
        : null,
    medianDurationMs: percentile(durations, 0.5),
    p95DurationMs: percentile(durations, 0.95),
    needsAttention: runs.filter((run) => run.status === "waiting").length,
  };
}

/** Mean cost per run over the window - the tiles' companion figure. */
export function meanRunCost(runs: readonly RunSummary[]): number | null {
  return mean(
    runs
      .filter((run) => isTerminalRunStatus(run.status))
      .map((run) => run.totalCost)
      .filter((cost): cost is number => cost != null),
  );
}

export const RUNS_CSV_COLUMNS: readonly CsvColumn[] = [
  { key: "export.col.run", label: "Run" },
  { key: "export.col.runId", label: "Run ID" },
  { key: "export.col.status", label: "Status" },
  { key: "export.col.trigger", label: "Trigger" },
  { key: "export.col.started", label: "Started" },
  { key: "export.col.durationMs", label: "Duration (ms)" },
  { key: "export.col.steps", label: "Steps" },
  { key: "export.col.succeededSteps", label: "Succeeded steps" },
  { key: "export.col.failedSteps", label: "Failed steps" },
  { key: "export.col.startedBy", label: "Started by" },
];

export function runsExportTable(
  runs: readonly RunSummary[],
  { t, timeZone }: CsvExportContext,
): ExportTable {
  const rows = [...runs]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((run) => [
      run.runNumber > 0 ? run.runNumber : "",
      run.id,
      run.status,
      run.triggerType,
      formatExportDateTime(run.createdAt, timeZone),
      run.durationMs ?? "",
      run.nodeCount,
      run.succeededCount,
      run.failedCount,
      run.createdByName ?? run.createdBy,
    ]);
  return { columns: columnLabels(RUNS_CSV_COLUMNS, t), rows };
}
