import { useEffect } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Flag } from "lucide-react";

import { RunStatusPill } from "~/components/runs/run-status-pill";
import { Fact, FactList, MonoBlock, PanelQuote } from "~/components/audit-logs/panel-blocks";
import { EmailApprovalBody } from "~/components/workflow/email-review";
import { DataBlock, ToolCallList } from "~/components/workflow/step-io";
import { parseReviewPayload } from "~/lib/review-payload";
import { DetailPanel, PanelSection } from "~/components/ui/organisms/detail-panel";
import type { RunStepDetail } from "~/lib/workflows.mappers";
import {
  formatDurationMs,
  parseApprovalDecision,
  parseLoopItemCount,
  stepDisplayName,
} from "~/lib/workflow-view";
import type { StepRecords } from "~/utils/run-audit";
import type { StepEditLinks } from "~/utils/run-edit-links";
import { isTextEntryTarget } from "./logs-round-quick-view-logic";
import { useRunStatusChip } from "~/components/runs/use-run-status-chip";

const NO_RECORDS: StepRecords = { actions: [], decision: null, failedAttempts: [] };

const NO_RUN_STEPS: readonly RunStepDetail[] = [];

const NO_EDIT_LINKS: StepEditLinks = { node: null, agent: null };

const EDIT_LINK =
  "whitespace-nowrap text-small font-medium leading-4 text-[var(--accent-blue)] transition-colors duration-fast ease-out hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

function timeOfDay(ms: number | null, timeZone: string): string {
  if (ms == null) return "-";
  return new Date(ms).toLocaleTimeString("en-US", { hour12: false, timeZone });
}

/**
 * The details of one step of a run, in a sheet over the run's audit: its
 * status, input and output, tool calls, decision, and failed attempts, with
 * links to edit the step's node or agent when there are any. Previous and
 * Next, or the Left and Right arrow keys, step through the steps. Payloads are
 * hidden from a reader who cannot edit the workflow.
 */
export function RunStepPanel({
  open,
  step,
  records = NO_RECORDS,
  editLinks = NO_EDIT_LINKS,
  position,
  total,
  canWrite,
  onClose,
  onPrevious,
  onNext,
  hasPrevious,
  hasNext,
  nodeNames,
  timeZone,
  runSteps = NO_RUN_STEPS,
}: {
  open: boolean;
  step: RunStepDetail | null;
  records?: StepRecords;
  editLinks?: StepEditLinks;
  position: number;
  total: number;
  canWrite: boolean;
  onClose: () => void;
  onPrevious: () => void;
  onNext: () => void;
  hasPrevious: boolean;
  hasNext: boolean;
  nodeNames?: Map<string, string>;
  timeZone: string;
  /** The whole run, so an email approval can name its attachments. */
  runSteps?: readonly RunStepDetail[];
}) {
  const { t } = useTranslation("common");
  const statusChip = useRunStatusChip();

  useEffect(() => {
    if (!open || step == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (isTextEntryTarget(e.target)) return;
      if (e.key === "ArrowLeft" && hasPrevious) onPrevious();
      if (e.key === "ArrowRight" && hasNext) onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step, hasPrevious, hasNext, onPrevious, onNext]);

  const decision =
    step != null && step.nodeType === "checkpoint" ? parseApprovalDecision(step.outputData) : null;
  // Payload redaction leaves no input, so this is null for a viewer who may not read it.
  const email = step != null && step.nodeType === "checkpoint" ? parseReviewPayload(step.inputData) : null;
  const chip = step != null ? statusChip(step.status) : null;
  const usage = step?.tokenUsage;
  const loopItems =
    step != null && step.nodeType === "loop" ? parseLoopItemCount(step.outputData) : null;

  return (
    <DetailPanel
      mode="sheet"
      open={open && step != null}
      onClose={onClose}
      ariaLabel={t("logs.stepDetail", "Step detail")}
      header={{
        title: t("logs.stepOfTotal", "Step {{current}} of {{total}}", {
          current: position,
          total,
        }),
        meta: chip?.label,
        nav: { onPrev: onPrevious, onNext, hasPrev: hasPrevious, hasNext },
      }}
      footer={
        <p className="text-small leading-4 text-[var(--text-muted)]">
          {canWrite
            ? t(
                "logs.payloadsVisible",
                "Payloads are visible because you can write to this workflow.",
              )
            : t(
                "logs.payloadsRedacted",
                "Payloads are redacted for your role. Ask a workflow editor if you need them.",
              )}
        </p>
      }
    >
      {step != null && chip != null ? (
        <>
          <PanelSection>
            <div className="flex items-start gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-body font-semibold leading-5 text-[var(--text-primary)]">
                  {stepDisplayName(step, nodeNames?.get(step.nodeId))}
                </span>
                {step.loopIndex != null ? (
                  <span className="truncate text-[11px] leading-4 text-[var(--text-muted)]">
                    {`[${step.loopIndex + 1}]`}
                  </span>
                ) : null}
              </div>
              <div className="shrink-0 pt-0.5">
                <RunStatusPill status={step.status} />
              </div>
            </div>
            {editLinks.node != null || editLinks.agent != null ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {editLinks.node != null ? (
                  <Link to={editLinks.node} className={EDIT_LINK}>
                    {t("logs.editNode", "Edit node")}
                  </Link>
                ) : null}
                {editLinks.agent != null ? (
                  <Link to={editLinks.agent} className={EDIT_LINK}>
                    {t("logs.editAgent", "Edit agent")}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </PanelSection>

          {decision ? (
            <PanelSection label={t("logs.decision", "Decision")}>
              <PanelQuote color="var(--accent-dark-purple)">
                <p className="whitespace-pre-wrap text-body font-medium leading-[22px] text-[var(--text-primary)]">
                  {decision.comment ?? t("logs.noComment", "No comment was left.")}
                </p>
              </PanelQuote>
              <p className="flex items-center gap-1.5 text-small leading-4 text-[var(--text-muted)]">
                <Flag
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--accent-dark-purple)" }}
                  strokeWidth={2}
                  aria-hidden
                />
                {records.decision?.actor
                  ? t("logs.decisionMeta", "{{decision}} by {{who}} · waited {{waited}}", {
                      decision: decision.decision,
                      who: records.decision.actor,
                      waited: formatDurationMs(step.durationMs),
                    })
                  : t("logs.decisionWaited", "{{decision}} · waited {{waited}}", {
                      decision: decision.decision,
                      waited: formatDurationMs(step.durationMs),
                    })}
              </p>
            </PanelSection>
          ) : null}

          {step.error ? (
            <PanelSection label={t("logs.error", "Error")}>
              <MonoBlock value={step.error} tone="danger" />
            </PanelSection>
          ) : null}

          {records.failedAttempts.length > 0 ? (
            <PanelSection label={t("logs.failedAttempts", "Failed attempts")}>
              <div className="flex flex-col gap-3">
                {records.failedAttempts.map((attempt) => (
                  <div key={attempt.id} className="flex flex-col gap-1.5">
                    <p className="text-small leading-4 text-[var(--text-muted)]">
                      <span className="font-medium text-[var(--text-secondary)]">
                        {attempt.label.charAt(0).toUpperCase() + attempt.label.slice(1)}
                      </span>
                      {" · "}
                      <span className="tabular-nums">{timeOfDay(attempt.atMs, timeZone)}</span>
                    </p>
                    {attempt.note != null ? (
                      <MonoBlock value={attempt.note} tone="danger" />
                    ) : (
                      <p className="text-small leading-4 text-[var(--text-muted)]">
                        {t("logs.attemptErrorHidden", "Error text hidden for your role")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </PanelSection>
          ) : null}

          {records.actions.length > 0 ? (
            <PanelSection
              label={t("logs.toolCallsN", "Tool calls · {{count}}", {
                count: records.actions.length,
              })}
            >
              <ToolCallList
                bare
                actions={records.actions}
                showPayloads={canWrite}
                ariaLabel={t("logs.toolCalls", "Tool calls")}
              />
            </PanelSection>
          ) : null}

          {step.nodeType === "condition" && step.routedTo != null ? (
            <PanelSection label={t("logs.routing", "Routing")}>
              <FactList>
                <Fact
                  label={t("logs.routedTo", "Routed to")}
                  value={
                    step.routedTo.length > 0
                      ? step.routedTo.map((id) => stepDisplayName({}, nodeNames?.get(id))).join(", ")
                      : t("workflow.step.stopped", "Stopped")
                  }
                />
              </FactList>
            </PanelSection>
          ) : null}

          <PanelSection label={t("logs.timing", "Timing")}>
            <FactList>
              <Fact label={t("logs.started", "Started")} value={timeOfDay(step.startedAt, timeZone)} />
              <Fact label={t("logs.finished", "Finished")} value={timeOfDay(step.completedAt, timeZone)} />
              <Fact label={t("logs.duration", "Duration")} value={formatDurationMs(step.durationMs)} />
              <Fact label={t("logs.attempt", "Attempt")} value={String(step.attempt)} />
            </FactList>
          </PanelSection>

          {step.model != null || usage != null || step.cost != null ? (
            <PanelSection
              label={
                step.nodeType === "checkpoint"
                  ? t("logs.humanGate", "Human gate")
                  : step.nodeType === "agent" || step.nodeType === "condition"
                    ? t("logs.modelCall", "Model call")
                    : t("logs.execution", "Execution")
              }
            >
              <FactList>
                <Fact
                  label={t("logs.model", "Model")}
                  value={step.model ?? "-"}
                  title={step.model ?? undefined}
                />
                <Fact
                  label={t("logs.inputTokens", "Input tokens")}
                  value={usage ? usage.promptTokens.toLocaleString("en-US") : "-"}
                />
                <Fact
                  label={t("logs.outputTokens", "Output tokens")}
                  value={usage ? usage.completionTokens.toLocaleString("en-US") : "-"}
                />
                <Fact
                  label={t("logs.cost", "Cost")}
                  value={step.cost == null ? "-" : `$${step.cost.toFixed(4)}`}
                />
              </FactList>
            </PanelSection>
          ) : null}

          <PanelSection label={t("logs.inputOutput", "Input / output")}>
            <div className="flex flex-col gap-1">
              {email ? (
                <EmailApprovalBody payload={email} steps={runSteps} />
              ) : (
                <DataBlock
                  label={
                    step.nodeType === "checkpoint"
                      ? t("workflow.step.toReview", "To review")
                      : t("workflow.step.userMessage", "User message")
                  }
                  value={step.inputData ?? ""}
                />
              )}
              <DataBlock
                label={t("workflow.step.output", "Output")}
                value={step.outputData ?? ""}
                meta={
                  loopItems != null
                    ? t("logs.nItems", "{{count}} items", { count: loopItems })
                    : undefined
                }
              />
            </div>
          </PanelSection>
        </>
      ) : null}
    </DetailPanel>
  );
}
