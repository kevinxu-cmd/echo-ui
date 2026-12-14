import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownRight,
  Download,
  GitBranch,
  type LucideIcon,
  Repeat,
  Upload,
  UserCheck,
  Workflow as WorkflowIcon,
  Wrench,
  Zap,
} from "lucide-react";
import { Spinner } from "~/components/ui/atoms/spinner";
import { EmailApprovalBody } from "~/components/workflow/email-review";
import { WorkflowFieldCard } from "~/components/workflow/field-card";
import { parseReviewPayload } from "~/lib/review-payload";
import type { RunStepAction, RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";
import { cn } from "~/utils/cn";
import {
  decidedByLabel,
  formatCost,
  formatDurationMs,
  formatTokenCount,
  parseApprovalDecision,
  parseLoopItemCount,
  runStatusChip,
  runStepActionStatusChip,
  stepDisplayName,
} from "~/lib/workflow-view";
import { tr } from "~/lib/tr";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/**
 * Lucide icon per definition node type (spec: piece 2 node list).
 *
 * Trigger is the bolt, matching the canvas node, the palette and the trigger
 * inspector. It was `Play`, which disagreed with all three and, worse, is the
 * mark on the Run button a few pixels away in this very view - so the run
 * trace was using one icon for "the step that started this" and "start
 * another one".
 */
export const NODE_TYPE_ICONS: Record<string, LucideIcon> = {
  trigger: Zap,
  agent: Bot,
  condition: GitBranch,
  loop: Repeat,
  checkpoint: UserCheck,
  file_upload: Upload,
  file_download: Download,
  sub_workflow: WorkflowIcon,
};

export const NODE_TYPE_LABELS: Record<string, string> = {
  trigger: "workflow.trigger",
  agent: "workflow.agent",
  condition: "workflow.condition",
  loop: "workflow.loop",
  checkpoint: "workflow.checkpoint",
  file_upload: "workflow.fileUpload",
  file_download: "workflow.fileDownload",
  sub_workflow: "workflow.subWorkflow",
};

export function StatusChip({ status }: { status: WorkflowRunStatus }) {
  const chip = runStatusChip(status);
  return (
    <span
      className="inline-flex w-fit items-center gap-1.5 rounded-md shadow-elevation-0 border border-solid px-[8px] py-[4px] text-[11px] font-semibold"
      style={{ color: chip.color, backgroundColor: chip.bg, borderColor: chip.border }}
    >
      {status === "running" || status === "pending" ? <Spinner className="size-3" /> : null}
      {chip.label}
    </span>
  );
}

const DATA_PREVIEW_CHARS = 600;
const COPIED_RESET_MS = 1500;

export function DataBlock({ label, value, meta }: { label: string; value: string; meta?: string }) {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(() => value.trim().length > 0);
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const truncated = value.length > DATA_PREVIEW_CHARS;
  const shown = showAll || !truncated ? value : `${value.slice(0, DATA_PREVIEW_CHARS)}…`;
  const Chevron = open ? ChevronDown : ChevronRight;
  const collapsedPreview =
    value.trim().length > 0
      ? value.trim().length > 80
        ? `${value.trim().slice(0, 80)}…`
        : value.trim()
      : t("workflow.empty", "(empty)");

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_RESET_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  function copyValue() {
    void navigator.clipboard
      ?.writeText(value)
      .then(() => setCopied(true))
      .catch(() => {});
  }

  return (
    <div className="rounded-[8px] border border-solid border-[var(--border-subtle)]">
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-left text-[11px] font-semibold tracking-wide text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <Chevron className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
          {label}
          <span className="font-normal normal-case tracking-normal text-[var(--text-disabled)] tabular-nums">
            {t("workflow.step.chars", "{{n}} chars", { n: value.length.toLocaleString("en-US") })}
          </span>
          {meta ? (
            <span className="font-normal normal-case tracking-normal text-[var(--text-disabled)] tabular-nums">
              · {meta}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={copyValue}
          aria-label={t("workflow.step.copyLabel", "Copy {{label}}", { label })}
          className="flex shrink-0 cursor-pointer items-center px-2.5 py-1.5 text-[var(--text-muted)] transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          {copied ? (
            <span className="text-[11px] font-medium text-[var(--accent-green)]">{t("common.copied", "Copied")}</span>
          ) : (
            <Copy className="size-3.5" strokeWidth={2} aria-hidden />
          )}
        </button>
      </div>
      {!open ? (
        <p className="border-t border-solid border-[var(--border-subtle)] px-2.5 py-1.5 text-[12px] leading-[1.45] text-[var(--text-muted)] line-clamp-2 whitespace-pre-wrap break-words">
          {collapsedPreview}
        </p>
      ) : (
        <div className="border-t border-solid border-[var(--border-subtle)] px-2.5 py-2">
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-[12px] leading-[1.5] text-[var(--text-primary)]">
            {shown || t("workflow.empty", "(empty)")}
          </pre>
          {truncated ? (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="mt-1 cursor-pointer text-[12px] font-medium text-[var(--text-secondary)] underline-offset-2 hover:underline focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              {showAll ? t("common.showLess", "Show less") : t("common.showAll", "Show all")}
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

const STEP_META_CHIP_CLASS =
  "inline-flex w-fit shrink-0 items-center gap-1 rounded-full bg-[var(--bg-tertiary)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]";

export function toolCallChipLabel(count: number): string | null {
  if (count <= 0) return null;
  return tr("workflow.step.toolCalls", {
    count,
    defaultValue_one: "{{count}} tool call",
    defaultValue: "{{count}} tool calls",
  });
}

function ActionStatusChip({ status }: { status: RunStepAction["status"] }) {
  const chip = runStepActionStatusChip(status);
  return (
    <span
      className="inline-flex w-fit shrink-0 items-center rounded-full border border-solid px-2 py-0.5 text-[11px] font-semibold"
      style={{ color: chip.color, backgroundColor: chip.bg, borderColor: chip.border }}
    >
      {chip.label}
    </span>
  );
}

export function ToolCallList({
  actions,
  showPayloads = true,
  title: titleProp,
  ariaLabel,
  bare = false,
}: {
  actions: readonly RunStepAction[];
  showPayloads?: boolean;
  title?: string;
  ariaLabel?: string;
  bare?: boolean;
}) {
  const { t } = useTranslation("common");
  if (actions.length === 0) return null;
  const title = titleProp ?? t("workflow.step.toolCallsTitle", "Tool calls");
  return (
    <section
      role="group"
      aria-label={ariaLabel ?? title}
      className={cn(
        "flex flex-col gap-1",
        !bare && "rounded-[10px] border border-solid border-[var(--border-subtle)] px-2.5 py-2",
      )}
    >
      {bare ? null : (
        <p className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">
          {title}
        </p>
      )}
      {!showPayloads ? (
        <p className="text-[11px] font-medium text-[var(--text-disabled)]">
          {t("workflow.step.toolIoHidden", "Tool arguments and output are hidden on this run.")}
        </p>
      ) : null}
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {actions.map((action) => (
          <li
            key={action.id}
            className="flex flex-col gap-1 rounded-[8px] border border-solid border-[var(--border-subtle)] px-2 py-1.5"
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Wrench className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
              <span className="min-w-0 truncate text-[12px] font-semibold text-[var(--text-primary)]">
                {action.toolName}
              </span>
              <ActionStatusChip status={action.status} />
            </div>
            {action.error ? (
              <p className="rounded-[6px] bg-[var(--accent-red-tint)] px-2 py-1 text-[12px] font-medium text-[var(--accent-red)]">
                {action.error}
              </p>
            ) : null}
            {showPayloads && action.arguments != null ? (
              <DataBlock
                label={t("workflow.step.arguments", "Arguments")}
                value={action.arguments}
                meta={action.argumentsTruncated ? t("workflow.step.truncated", "truncated") : undefined}
              />
            ) : null}
            {showPayloads && action.output != null ? (
              <DataBlock
                label={t("workflow.step.result", "Result")}
                value={action.output}
                meta={action.outputTruncated ? t("workflow.step.truncated", "truncated") : undefined}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

const NO_RUN_STEPS: readonly RunStepDetail[] = [];

export type StepIOProps = {
  step: RunStepDetail;
  showHeader?: boolean;
  label?: string;
  showPayloads?: boolean;
  runCreator?: { createdBy: string; createdByName: string | null } | null;
  nodeNames?: ReadonlyMap<string, string>;
  actions?: readonly RunStepAction[];
  /** The whole run, so an email approval can name its attachments. */
  runSteps?: readonly RunStepDetail[];
  children?: ReactNode;
};

export function StepIO({
  step,
  showHeader = true,
  label,
  showPayloads = true,
  runCreator = null,
  nodeNames,
  actions = [],
  runSteps = NO_RUN_STEPS,
  children,
}: StepIOProps) {
  const { t } = useTranslation("common");
  const Icon = NODE_TYPE_ICONS[step.nodeType] ?? WorkflowIcon;
  const decision = step.nodeType === "checkpoint" ? parseApprovalDecision(step.outputData) : null;
  const email = step.nodeType === "checkpoint" ? parseReviewPayload(step.inputData) : null;
  const decider = decision ? decidedByLabel(decision.decidedBy, runCreator) : null;
  const routes = step.nodeType === "condition" ? step.routedTo : null;
  const routedToName = routes?.length ? routes.map((id) => stepDisplayName({}, nodeNames?.get(id))).join(", ") : null;
  const loopItemCount = step.nodeType === "loop" ? parseLoopItemCount(step.outputData) : null;
  const toolChipLabel = toolCallChipLabel(actions.length);
  // Model and tool count ride in BOTH header variants: the node panel renders
  // the compact one, and that is exactly where an operator asks "which model
  // answered, and what did it touch".
  const identityChips = (
    <>
      {step.model ? (
        <Tooltip label={t("workflow.step.model", "Model")}>
          <span className={STEP_META_CHIP_CLASS}>
            {step.model}
          </span>
        </Tooltip>
      ) : null}
      {toolChipLabel ? (
        <span className={STEP_META_CHIP_CLASS}>
          <Wrench className="size-3 shrink-0" strokeWidth={2} aria-hidden />
          {toolChipLabel}
        </span>
      ) : null}
    </>
  );
  const metrics = (
    <span className="ml-auto flex items-center gap-2 text-[12px] font-medium text-[var(--text-secondary)] tabular-nums">
      <span>{formatDurationMs(step.durationMs)}</span>
      {step.tokenUsage ? (
        <span>
          {t("workflow.step.tokenSplit", "{{prompt}} + {{completion}} tok", {
            prompt: formatTokenCount(step.tokenUsage.promptTokens),
            completion: formatTokenCount(step.tokenUsage.completionTokens),
          })}
        </span>
      ) : null}
      {step.cost != null ? <span>{formatCost(step.cost)}</span> : null}
    </span>
  );
  return (
    <div>
      {showHeader ? (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-[var(--bg-secondary)]" aria-hidden>
            <Icon className="size-3.5 text-[var(--text-muted)]" strokeWidth={2} />
          </span>
          <span className="text-[13px] font-semibold text-[var(--text-primary)]">{label ?? stepDisplayName(step)}</span>
          <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-disabled)]">
            {NODE_TYPE_LABELS[step.nodeType] ? t(NODE_TYPE_LABELS[step.nodeType]) : step.nodeType}
          </span>
          {step.agentName ? (
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">{step.agentName}</span>
          ) : null}
          {identityChips}
          <StatusChip status={step.status} />
          {metrics}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {identityChips}
          <StatusChip status={step.status} />
          {metrics}
        </div>
      )}
      {routes ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
          <CornerDownRight className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
          {routedToName ? (
            <>
              {t("workflow.step.routedTo", "routed to")} <span className="font-semibold text-[var(--text-primary)]">{routedToName}</span>
            </>
          ) : (
            t("workflow.step.stopped", "Stopped")
          )}
        </p>
      ) : null}
      {decision ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
          <UserCheck className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
          {t("workflow.step.decision", "decision")}{" "}
          <span
            className="font-semibold"
            style={{
              color: decision.decision === "approved" ? "var(--accent-green)" : "var(--accent-red)",
            }}
          >
            {decision.decision === "approved"
              ? t("workflow.step.approved", "approved")
              : t("workflow.step.rejected", "rejected")}
          </span>
          {decider ? <span className="shrink-0 text-[var(--text-disabled)]">{t("workflow.step.by", "by {{name}}", { name: decider })}</span> : null}
          {decision.comment ? (
            <span className="truncate text-[var(--text-disabled)]">· {decision.comment}</span>
          ) : null}
        </p>
      ) : null}
      {step.error ? (
        <p className="mt-1.5 rounded-[8px] bg-[var(--accent-red-tint)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--accent-red)]">
          {step.error}
        </p>
      ) : null}
      {!showPayloads ? (
        <p className="mt-1.5 text-[11px] font-medium text-[var(--text-disabled)]">
          {t("workflow.step.ioHidden", "Inputs and outputs are hidden on this run.")}
        </p>
      ) : step.inputData != null || step.outputData != null ? (
        <div className="mt-3 flex flex-col gap-3">
          {email ? (
            <EmailApprovalBody payload={email} steps={runSteps} />
          ) : step.inputData != null ? (
            <WorkflowFieldCard
              label={step.nodeType === "checkpoint" ? t("workflow.step.toReview", "To review") : t("workflow.step.userMessage", "User message")}
              value={step.inputData}
              maxRows={20}
              context={step.agentName ?? undefined}
            />
          ) : null}
          {step.outputData != null ? (
            <WorkflowFieldCard
              label={t("workflow.step.output", "Output")}
              value={step.outputData}
              maxRows={20}
              context={step.agentName ?? undefined}
              badge={
                loopItemCount != null ? (
                  <span className={STEP_META_CHIP_CLASS}>
                    {t("workflow.step.items", {
                      count: loopItemCount,
                      defaultValue_one: "{{count}} item",
                      defaultValue: "{{count}} items",
                    })}
                  </span>
                ) : null
              }
            />
          ) : null}
        </div>
      ) : null}
      {actions.length > 0 ? (
        <div className="mt-1.5">
          <ToolCallList actions={actions} showPayloads={showPayloads} />
        </div>
      ) : null}
      {children != null ? <div className="mt-1.5">{children}</div> : null}
    </div>
  );
}
