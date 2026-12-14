import { useTranslation } from "react-i18next";
import { useTimeZone } from "~/hooks/use-time-zone";
import { formatRunTimestamp } from "~/components/workflow/workflow-overview-logic";
import {
  formatCost,
  formatDurationMs,
  formatTokenCount,
  runNumberLabel,
} from "~/lib/workflow-view";
import type {
  RunDetail,
  RunStepDetail,
  WorkflowRunError,
  WorkflowRunStatus,
} from "~/lib/workflows.mappers";
import {
  deriveRunStall,
  deriveRunVerdict,
  machineTimeMs,
  type RunVerdictKind,
} from "./run-verdict-logic";
import { VersionTag } from "./version-tag";
import { useRunStatusChip } from "~/components/runs/use-run-status-chip";

const VERDICT_KEYS: Record<RunVerdictKind, string> = {
  clean: "workflow.verdict.clean",
  blocked: "workflow.verdict.blocked",
  failed: "workflow.verdict.failed",
  rejected: "workflow.verdict.rejected",
  cancelled: "workflow.verdict.cancelled",
  running: "workflow.verdict.running",
  pending: "workflow.verdict.pending",
};

const VERDICT_FALLBACKS: Record<RunVerdictKind, string> = {
  clean: "Clean run",
  blocked: "Blocked at approval",
  failed: "Failed",
  rejected: "Rejected at approval",
  cancelled: "Cancelled",
  running: "Running",
  pending: "Queued",
};

const VERDICT_STATUS: Record<RunVerdictKind, WorkflowRunStatus> = {
  clean: "succeeded",
  blocked: "waiting",
  failed: "failed",
  rejected: "rejected",
  cancelled: "cancelled",
  running: "running",
  pending: "pending",
};

function MetricPair({ label, value }: { label: string; value: string }) {
  return (
    <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">
      {label} <span className="font-semibold text-[var(--text-primary)] tabular-nums">{value}</span>
    </span>
  );
}

export function RunVerdictLine({
  status,
  runError,
  steps,
  detail,
  nowMs,
  versionLabel,
  resolveNodeLabel,
  onSelectNode,
}: {
  status: WorkflowRunStatus | null;
  runError: WorkflowRunError | null;
  steps: RunStepDetail[];
  detail: RunDetail | null;
  nowMs: number;
  versionLabel?: string | null;
  resolveNodeLabel?: (nodeId: string) => string;
  onSelectNode?: (nodeId: string) => void;
}) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const statusChip = useRunStatusChip();
  const verdict = deriveRunVerdict(status, runError, steps);
  const chip = statusChip(VERDICT_STATUS[verdict.kind]);
  const machineMs = machineTimeMs(steps);
  const stall = deriveRunStall(status, detail, steps, nowMs);
  const failedLabel =
    verdict.failedNodeId != null
      ? (resolveNodeLabel?.(verdict.failedNodeId) ?? null)
      : null;

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-solid border-[var(--border-subtle)] px-3 py-1.5">
      <span
        className="inline-flex shrink-0 items-center gap-1.5 rounded-md shadow-elevation-0 border border-solid px-[8px] py-[4px] text-[12px] font-semibold"
        style={{ color: chip.color, backgroundColor: chip.bg, borderColor: chip.border }}
      >
        {t(VERDICT_KEYS[verdict.kind], VERDICT_FALLBACKS[verdict.kind])}
        {verdict.kind === "failed" && failedLabel != null ? (
          <>
            {t("workflow.verdict.at", " at ")}
            {onSelectNode != null && verdict.failedNodeId != null ? (
              <button
                type="button"
                onClick={() => onSelectNode(verdict.failedNodeId!)}
                className="cursor-pointer rounded-[4px] underline decoration-dotted underline-offset-2 focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              >
                {failedLabel}
              </button>
            ) : (
              <span>{failedLabel}</span>
            )}
          </>
        ) : null}
      </span>

      {stall != null ? (
        <span
          role="status"
          className="text-[11.5px] font-medium"
          style={{ color: "var(--accent-dark-yellow)" }}
        >
          {stall.detail}
        </span>
      ) : null}

      {machineMs != null ? <MetricPair label={t("workflow.verdict.machineTime", "machine time")} value={formatDurationMs(machineMs)} /> : null}
      {detail?.totalCost != null ? <MetricPair label={t("workflow.verdict.cost", "cost")} value={formatCost(detail.totalCost)} /> : null}
      {detail?.totalTokens != null ? (
        <MetricPair label={t("workflow.verdict.tokens", "tokens")} value={formatTokenCount(detail.totalTokens)} />
      ) : null}

      {detail != null ? (
        <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-[var(--text-disabled)] tabular-nums">
          <span className="font-semibold text-[var(--text-secondary)]">
            {runNumberLabel(detail.runNumber)}
          </span>
          {versionLabel != null ? <VersionTag label={versionLabel} /> : null}
          <span>{formatRunTimestamp(nowMs, detail.createdAt, timeZone)}</span>
        </span>
      ) : null}
    </div>
  );
}
