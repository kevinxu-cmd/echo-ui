/**
 * Side-by-side run comparison (design doc section 3.4) - the feature the
 * published view must never have. Baseline and against are picked from the
 * open tabs; rows that differ are tinted so scanning finds the divergence
 * rather than reading every row.
 */

import { useTranslation } from "react-i18next";
import { Columns2 } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/molecules/select";
import { runNumberLabel } from "~/lib/workflow-view";
import type { WorkflowRunStatus } from "~/lib/workflows.mappers";
import {
  buildComparePerNode,
  buildCompareSummary,
  type CompareCell,
  type CompareRow,
  type CompareRunInput,
} from "./run-compare-logic";
import { useRunStatusChip } from "~/components/runs/use-run-status-chip";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/** 7% yellow mix - the mockup's "differs" tint; never a lifecycle color. */
const DIFF_TINT = "color-mix(in srgb, var(--accent-yellow) 7%, transparent)";

const ROW_GRID = "grid grid-cols-[172px_1fr_1fr] items-center gap-x-3";

function StatusPill({ status }: { status: WorkflowRunStatus }) {
  const statusChip = useRunStatusChip();
  const chip = statusChip(status);
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-md shadow-elevation-0 border border-solid px-[8px] py-[4px] text-[10px] font-semibold"
      style={{ color: chip.color, backgroundColor: chip.bg, borderColor: chip.border }}
    >
      {chip.label}
    </span>
  );
}

function Cell({ cell }: { cell: CompareCell }) {
  const { t } = useTranslation("common");
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5 py-1.5">
      {cell.status != null ? <StatusPill status={cell.status} /> : null}
      <span
        className={
          cell.value === "not run"
            ? "text-[12px] font-medium text-[var(--text-muted)]"
            : "text-[12px] font-medium text-[var(--text-primary)] tabular-nums"
        }
      >
        {cell.value}
      </span>
      {cell.muted != null ? (
        <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
          {cell.muted}
        </span>
      ) : null}
      {cell.iterations != null ? (
        <Tooltip label={t("workflow.inspector.executions", { count: cell.iterations, defaultValue: "{{count}} executions" })}>
          <span
            className="shrink-0 rounded-[4px] bg-[var(--accent-orange-tint)] px-1 text-[9px] font-bold text-[var(--accent-orange)] tabular-nums"
          >
            {cell.iterations}×
          </span>
        </Tooltip>
      ) : null}
      {cell.delta != null ? (
        <span
          className="shrink-0 rounded-[4px] px-1 py-px text-[10px] font-bold tabular-nums"
          style={
            cell.delta.direction === "up"
              ? { color: "var(--accent-red)", backgroundColor: "var(--accent-red-tint)" }
              : {
                  color: "var(--accent-dark-green)",
                  backgroundColor: "var(--accent-green-tint)",
                }
          }
        >
          {cell.delta.label}
        </span>
      ) : null}
    </span>
  );
}

function Row({ row }: { row: CompareRow }) {
  return (
    <div
      className={`${ROW_GRID} border-b border-solid border-[var(--border-subtle)] px-3 last:border-b-0`}
      style={row.diff ? { backgroundColor: DIFF_TINT } : undefined}
    >
      <span className="min-w-0 truncate py-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
        {row.label}
      </span>
      <Cell cell={row.a} />
      <Cell cell={row.b} />
    </div>
  );
}

function SubHeader({ cells }: { cells: [string, string, string] }) {
  return (
    <div
      className={`${ROW_GRID} border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-1.5`}
    >
      {cells.map((cell, index) => (
        <span
          key={index}
          className="text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]"
        >
          {cell}
        </span>
      ))}
    </div>
  );
}

export type CompareTabOption = { runId: string; label: string };

export function RunCompare({
  options,
  baseline,
  against,
  onBaselineChange,
  onAgainstChange,
  labels,
  versionLabels,
}: {
  /** The open tabs, in strip order. */
  options: CompareTabOption[];
  baseline: CompareRunInput;
  against: CompareRunInput;
  onBaselineChange: (runId: string) => void;
  onAgainstChange: (runId: string) => void;
  /** Display label per node id (host-resolved); agent names cover the rest. */
  labels?: Record<string, string>;
  /** Version label per RUN id - see `buildCompareSummary`. */
  versionLabels?: Record<string, string>;
}) {
  const { t } = useTranslation("common");
  const summary = buildCompareSummary(baseline, against, versionLabels);
  const perNode = buildComparePerNode(baseline, against, labels);
  const optionLabel = (runId: string) =>
    options.find((option) => option.runId === runId)?.label ?? runNumberLabel(null);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto p-3">
      <div className="min-w-[620px] overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)]">
        <div className={`${ROW_GRID} border-b border-solid border-[var(--border-subtle)] px-3 py-2`}>
          <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-primary)]">
            <Columns2 className="size-3.5 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
            {t("workflow.compare.comparing", "Comparing")}
          </span>
          <Select value={baseline.runId} onValueChange={onBaselineChange}>
            <SelectTrigger size="sm" aria-label={t("workflow.compare.baselineRun", "Baseline run")} className="w-auto min-w-[140px]">
              <SelectValue>{optionLabel(baseline.runId)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.runId} value={option.runId}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={against.runId} onValueChange={onAgainstChange}>
            <SelectTrigger size="sm" aria-label={t("workflow.compare.comparisonRun", "Comparison run")} className="w-auto min-w-[140px]">
              <SelectValue>{optionLabel(against.runId)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.runId} value={option.runId}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <SubHeader cells={[t("workflow.compare.run", "Run"), t("workflow.compare.baseline", "Baseline"), t("workflow.compare.against", "Against")]} />
        {summary.map((row) => (
          <Row key={row.key} row={row} />
        ))}

        {perNode.length > 0 ? (
          <>
            <SubHeader
              cells={[t("workflow.compare.perNode", "Per node"), optionLabel(baseline.runId), optionLabel(against.runId)]}
            />
            {perNode.map((row) => (
              <Row key={row.key} row={row} />
            ))}
          </>
        ) : null}
      </div>
      <p className="mt-2 min-w-[620px] text-[11px] font-medium text-[var(--text-muted)]">
        {t("workflow.compare.diffHint", "Rows that differ are tinted. Open more runs as tabs to swap either side.")}
      </p>
    </div>
  );
}
