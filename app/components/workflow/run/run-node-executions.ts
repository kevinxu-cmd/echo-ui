/**
 * Pure run-execution derivations for the canvas node card.
 *
 * Run mode paints node borders from `run-map-overlay`, but the card itself has
 * to say what actually happened: how long the step took, what it cost, whether
 * it retried, and - for a loop node - one line per iteration.
 *
 * Everything here is pure so `run-node-executions.test.ts` covers it without
 * rendering the canvas, and every field is omitted rather than placeholdered
 * when the engine recorded nothing (the expanded-view cleanup rule: a row must
 * add information).
 */

import { formatCost, formatDurationMs, runStatusChip } from "~/lib/workflow-view";
import type { RunStepDetail } from "~/lib/workflows.mappers";

/** `860`, `1.2k`, `12.5k`, `3.4m` - token totals at node scale. */
export function workflowCompactTokenCount(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return "0";
  if (tokens < 1000) return String(Math.round(tokens));
  const divisor = tokens < 1_000_000 ? 1000 : 1_000_000;
  const suffix = divisor === 1000 ? "k" : "m";
  const scaled = tokens / divisor;
  // Two significant-ish digits: 1.2k / 12.5k / 128k.
  const text = scaled >= 100 ? String(Math.round(scaled)) : scaled.toFixed(1).replace(/\.0$/, "");
  return `${text}${suffix}`;
}

/** Prompt + completion, or null when the engine recorded no usage for the step. */
export function workflowRunStepTokenTotal(step: Pick<RunStepDetail, "tokenUsage">): number | null {
  const usage = step.tokenUsage;
  if (usage == null) return null;
  const total = usage.promptTokens + usage.completionTokens;
  return Number.isFinite(total) && total > 0 ? total : null;
}

function durationLabel(durationMs: number | null | undefined): string | null {
  if (durationMs == null || !Number.isFinite(durationMs) || durationMs < 0) return null;
  return formatDurationMs(durationMs);
}

export type RunStepMetaLine = {
  statusLabel: string;
  /** CSS color expression from the shared run-status tokens (green / red / yellow / muted). */
  statusColor: string;
  /** Duration, retry, tokens, cost - only the ones the engine actually recorded. */
  facts: string[];
};

/**
 * The line above the run I/O: what state this execution reached and what it
 * cost to get there. `attempt` shows only past the first try (the engine
 * mutates the step row in place on retry, so "attempt 1" is just noise), and a
 * zero cost is dropped for the same reason.
 */
export function workflowRunStepMetaLine(
  step: Pick<RunStepDetail, "status" | "durationMs" | "attempt" | "tokenUsage" | "cost">,
): RunStepMetaLine {
  const chip = runStatusChip(step.status);
  const facts: string[] = [];
  const duration = durationLabel(step.durationMs);
  if (duration != null) facts.push(duration);
  if (step.attempt > 1) facts.push(`attempt ${step.attempt}`);
  const tokens = workflowRunStepTokenTotal(step);
  if (tokens != null) facts.push(`${workflowCompactTokenCount(tokens)} tokens`);
  if (step.cost != null && Number.isFinite(step.cost) && step.cost > 0) {
    facts.push(formatCost(step.cost));
  }
  return { statusLabel: chip.label, statusColor: chip.color, facts };
}

export const RUN_STEP_ERROR_MAX = 160;

/** The failure reason at node scale; the full text stays in the run inspector. */
export function workflowRunStepErrorLine(error: string | null | undefined): string | null {
  const trimmed = error?.trim() ?? "";
  if (trimmed.length === 0) return null;
  return trimmed.length > RUN_STEP_ERROR_MAX ? `${trimmed.slice(0, RUN_STEP_ERROR_MAX)}…` : trimmed;
}

export type RunExecutionRow = {
  /** React key - the step id is unique per execution. */
  key: string;
  /** `#1`, `#2`, … - the 1-based loop iteration. */
  label: string;
  statusLabel: string;
  statusColor: string;
  /** Formatted duration, or null while the engine has not recorded one. */
  duration: string | null;
};

export type RunExecutionRows = {
  rows: RunExecutionRow[];
  /** Executions the cap left out. They are the OLDEST ones, so the host renders
   *  the "+N more" note above the rows - the newest iteration stays visible. */
  hiddenCount: number;
};

export const RUN_EXECUTION_ROW_CAP = 5;

/**
 * One compact row per execution of a node, oldest first (the order
 * `groupExecutionsByNode` already produces). Only the newest `cap` survive:
 * a 40-iteration loop must not turn a node card into a scroll region, and the
 * full history is one click away in the run inspector.
 */
export function workflowRunExecutionRows(
  executions: readonly RunStepDetail[] | null | undefined,
  cap: number = RUN_EXECUTION_ROW_CAP,
): RunExecutionRows {
  const all = executions ?? [];
  const rows: RunExecutionRow[] = all.map((step, index) => {
    const chip = runStatusChip(step.status);
    return {
      key: step.id,
      label: `#${(step.loopIndex ?? index) + 1}`,
      statusLabel: chip.label,
      statusColor: chip.color,
      duration: durationLabel(step.durationMs),
    };
  });
  if (cap <= 0 || rows.length <= cap) return { rows, hiddenCount: 0 };
  return { rows: rows.slice(rows.length - cap), hiddenCount: rows.length - cap };
}
