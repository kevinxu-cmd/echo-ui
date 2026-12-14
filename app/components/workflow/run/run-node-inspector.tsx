import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronRight, RotateCcw, Workflow as WorkflowIcon } from "lucide-react";

import { PanelSection, PanelSections } from "~/components/ui/organisms/detail-panel";
import { ConfirmDialog } from "~/components/ui/organisms/confirm-dialog";
import { Button } from "~/components/ui/atoms/button";
import { NODE_TYPE_ICONS, NODE_TYPE_LABELS, StepIO, ToolCallList } from "~/components/workflow/step-io";
import { formatDurationMs } from "~/lib/workflow-view";
import type { RunStepAction, RunStepDetail } from "~/lib/workflows.mappers";
import { cn } from "~/utils/cn";
import {
  attemptChipLabel,
  executionRowLabel,
  groupNodeActions,
  isExecutionExpanded,
} from "./run-overview-logic";
import { extractFileEntries, RunFilePreviewSection } from "./run-file-preview-panel";
import { useRunStatusChip } from "~/components/runs/use-run-status-chip";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { OverlayScrollArea } from "~/components/ui/atoms/overlay-scroll-area";

const MUTED_CHIP_CLASS =
  "w-fit shrink-0 rounded-md shadow-elevation-0 bg-[var(--bg-tertiary)] px-[8px] py-[4px] text-[11px] font-medium text-[var(--text-muted)] tabular-nums";

const EMPTY_OVERRIDES: ReadonlyMap<string, boolean> = new Map();

const NO_ACTIONS: readonly RunStepAction[] = [];

/** Every section the run node inspector can show, in the order the app ships them. */
const RUN_NODE_SECTIONS = ["dataFlow", "uploadedFile", "execution", "discarded"] as const;

function stepFileRecord(step: RunStepDetail): Record<string, unknown> | null {
  const raw = step.outputData ?? step.inputData;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

function FilePreview({ record }: { record: Record<string, unknown> }) {
  const { t } = useTranslation("common");
  const files = extractFileEntries(record);
  if (files.length === 0) return null;
  return (
    <div className="rounded-[10px] border border-solid border-[var(--border-subtle)] px-2.5 py-2">
      <p className="mb-1.5 text-[9.5px] font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">{t("workflow.inspector.uploadedFile", "Uploaded file")}</p>
      <RunFilePreviewSection input={record} />
    </div>
  );
}

function StepFilePreview({ step }: { step: RunStepDetail }) {
  const record = stepFileRecord(step);
  if (!record) return null;
  return <FilePreview record={record} />;
}

export type RunNodeFlowRef = { id: string; label: string; executed: boolean };

function FlowNodePill({
  node,
  onSelect,
}: {
  node: RunNodeFlowRef;
  onSelect?: (nodeId: string) => void;
}) {
  const { t } = useTranslation("common");
  const className = cn(
    "inline-flex max-w-full items-center rounded-[6px] border border-solid px-1.5 py-0.5 text-[11px] font-medium",
    node.executed
      ? "border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
      : "border-dashed border-[var(--border-subtle)] text-[var(--text-disabled)]",
  );
  const title = node.executed ? node.label : t("workflow.inspector.didNotRun", "{{label}} · did not run", { label: node.label });
  if (onSelect == null) {
    return (
      <Tooltip label={title}>
        <span className={className}>
          <span className="truncate">{node.label}</span>
        </span>
      </Tooltip>
    );
  }
  return (
    <Tooltip label={title}>
      <button
        type="button"
        onClick={() => onSelect(node.id)}
        className={cn(
          className,
          "cursor-pointer transition-colors duration-fast ease-out hover:border-[var(--border-default)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]",
        )}
      >
        <span className="truncate">{node.label}</span>
      </button>
    </Tooltip>
  );
}

function DataFlowBlock({
  nodeLabel,
  dataFlow,
  onSelectNode,
}: {
  nodeLabel: string;
  dataFlow: { upstream: RunNodeFlowRef[]; downstream: RunNodeFlowRef[] };
  onSelectNode?: (nodeId: string) => void;
}) {
  const { t } = useTranslation("common");
  const executedUpstream = dataFlow.upstream.filter((node) => node.executed).length;
  const kickerClass =
    "w-9 shrink-0 pt-0.5 text-[9.5px] font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]";
  return (
    <div className="flex flex-col gap-1.5">
      {dataFlow.upstream.length > 0 ? (
        <div className="flex items-start gap-2">
          <span className={kickerClass}>{t("workflow.inspector.in", "In")}</span>
          <div className="flex min-w-0 flex-1 flex-wrap gap-1">
            {dataFlow.upstream.map((node) => (
              <FlowNodePill key={node.id} node={node} onSelect={onSelectNode} />
            ))}
          </div>
        </div>
      ) : null}
      <div className="flex items-start gap-2">
        <span className={kickerClass}>{t("workflow.inspector.this", "This")}</span>
        <span className="inline-flex max-w-full items-center rounded-[6px] border border-solid border-[var(--accent-orange)]/40 bg-[var(--accent-orange-tint)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
          <span className="truncate">{nodeLabel}</span>
        </span>
      </div>
      {dataFlow.downstream.length > 0 ? (
        <div className="flex items-start gap-2">
          <span className={kickerClass}>{t("workflow.inspector.out", "Out")}</span>
          <div className="flex min-w-0 flex-1 flex-wrap gap-1">
            {dataFlow.downstream.map((node) => (
              <FlowNodePill key={node.id} node={node} onSelect={onSelectNode} />
            ))}
          </div>
        </div>
      ) : null}
      {executedUpstream > 1 ? (
        <p className="text-[10.5px] font-medium leading-snug text-[var(--text-disabled)]">
          {t("workflow.inspector.inputsMerged", {defaultValue: "Inputs merged from {{count}} upstream nodes.", count: executedUpstream})}
        </p>
      ) : null}
    </div>
  );
}

export function RunNodeInspector({
  runId,
  nodeId,
  nodeLabel,
  nodeType,
  agentName,
  executions,
  actions = NO_ACTIONS,
  showPayloads = true,
  runCreator = null,
  nodeNames,
  dataFlow = null,
  onSelectNode,
  runInput = null,
  onRunFromHere,
  runFromHereBusy = false,
  steps,
}: {
  runId: string;
  nodeId: string;
  nodeLabel: string;
  nodeType: string;
  agentName: string | null;
  executions: RunStepDetail[];
  actions?: readonly RunStepAction[];
  showPayloads?: boolean;
  runCreator?: { createdBy: string; createdByName: string | null } | null;
  nodeNames?: ReadonlyMap<string, string>;
  dataFlow?: { upstream: RunNodeFlowRef[]; downstream: RunNodeFlowRef[] } | null;
  onSelectNode?: (nodeId: string) => void;
  runInput?: Record<string, unknown> | null;
  onRunFromHere?: () => void | Promise<unknown>;
  runFromHereBusy?: boolean;
  /** The whole run, so an email approval can name its attachments. */
  steps?: readonly RunStepDetail[];
}) {
  const { t } = useTranslation("common");
  const statusChip = useRunStatusChip();
  const Icon = NODE_TYPE_ICONS[nodeType] ?? WorkflowIcon;
  const actionGroups = useMemo(() => groupNodeActions(actions, nodeId), [actions, nodeId]);
  const actionsFor = (stepId: string) => actionGroups.byStepId.get(stepId) ?? NO_ACTIONS;
  const latestStepId = executions.length > 0 ? executions[executions.length - 1].id : null;

  // Expansion overrides are scoped to (run, node); selecting another node or
  // run drops stale toggles via the render-time state-reset pattern.
  const scopeKey = `${runId}:${nodeId}`;
  const [expansion, setExpansion] = useState<{
    key: string;
    overrides: ReadonlyMap<string, boolean>;
  }>(() => ({ key: scopeKey, overrides: EMPTY_OVERRIDES }));
  if (expansion.key !== scopeKey) setExpansion({ key: scopeKey, overrides: EMPTY_OVERRIDES });
  const overrides = expansion.key === scopeKey ? expansion.overrides : EMPTY_OVERRIDES;

  const toggle = (stepId: string, expanded: boolean) =>
    setExpansion((prev) => {
      const next = new Map(prev.key === scopeKey ? prev.overrides : EMPTY_OVERRIDES);
      next.set(stepId, !expanded);
      return { key: scopeKey, overrides: next };
    });

  const [confirmRunFromHere, setConfirmRunFromHere] = useState(false);
  const single = executions.length === 1 ? executions[0] : null;
  const singleAttemptChip = single != null ? attemptChipLabel(single.attempt) : null;

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
      <div className="flex shrink-0 items-center gap-2.5 border-b border-solid border-[var(--color-border-subtle)] px-4 py-3">
        <span
          className="flex size-7 shrink-0 items-center justify-center rounded-[6px] bg-[var(--bg-secondary)]"
          aria-hidden
        >
          <Icon className="size-4 text-[var(--text-muted)]" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-2">
            <span className="min-w-0 truncate text-[13px] font-semibold text-[var(--text-primary)]">
              {nodeLabel}
            </span>
            <span className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-[var(--text-disabled)]">
              {NODE_TYPE_LABELS[nodeType] ? t(NODE_TYPE_LABELS[nodeType]) : nodeType}
            </span>
          </p>
          {agentName ? (
            <p className="min-w-0 truncate text-[12px] text-[var(--text-secondary)]">{agentName}</p>
          ) : null}
        </div>
        {executions.length > 1 ? (
          <Tooltip label={t("workflow.inspector.executions", { count: executions.length, defaultValue: "{{count}} executions" })}>
            <span className={MUTED_CHIP_CLASS}>
              x{executions.length}
            </span>
          </Tooltip>
        ) : null}
        {onRunFromHere ? (
          <Button
            variant="outline"
            size="xs"
            className="shrink-0"
            leftIcon={<RotateCcw className="size-3.5" strokeWidth={2} aria-hidden />}
            disabled={runFromHereBusy}
            onClick={() => setConfirmRunFromHere(true)}
          >
            {t("workflow.inspector.runFromHere", "Run from here")}
          </Button>
        ) : null}
      </div>
      {onRunFromHere ? (
        <ConfirmDialog
          open={confirmRunFromHere}
          onOpenChange={setConfirmRunFromHere}
          tone="warning"
          title={t("workflow.inspector.runFromHereTitle", "Run from {{label}}?", { label: nodeLabel })}
          description={t(
            "workflow.inspector.runFromHereDescription",
            "Starts a new run that reuses this run's results, then runs {{label}} and everything that depends on it again. A step inside a loop reruns the whole loop. Tool actions in those steps, such as sending email or posting messages, happen again.",
            { label: nodeLabel },
          )}
          confirmLabel={t("workflow.inspector.runFromHere", "Run from here")}
          busy={runFromHereBusy}
          onConfirm={onRunFromHere}
        />
      ) : null}

      <OverlayScrollArea viewportClassName="flex flex-col">
        <PanelSections
          panel="run-node"
          order={RUN_NODE_SECTIONS}
          sections={{
            dataFlow: dataFlow != null ? (
              <PanelSection label={t("workflow.inspector.dataFlow", "Data flow")}>
                <DataFlowBlock nodeLabel={nodeLabel} dataFlow={dataFlow} onSelectNode={onSelectNode} />
              </PanelSection>
            ) : null,
            uploadedFile:
              nodeType === "trigger" && showPayloads && extractFileEntries(runInput).length > 0 ? (
                <PanelSection label={t("workflow.inspector.uploadedFile", "Uploaded file")}>
                  <RunFilePreviewSection input={runInput} />
                </PanelSection>
              ) : null,
            execution: (
              <PanelSection
                label={
                  executions.length > 1
                    ? t("workflow.inspector.executionsTitle", "Executions")
                    : t("workflow.inspector.executionTitle", "Execution")
                }
              >
                {executions.length === 0 ? (
                  <p className="rounded-[10px] border border-dashed border-[var(--border-subtle)] px-3 py-4 text-center text-[12px] text-[var(--text-muted)]">
                    {t("workflow.inspector.notExecuted", "This node has not executed in this run.")}
                  </p>
                ) : single != null ? (
                  <>
                    {singleAttemptChip ? <span className={MUTED_CHIP_CLASS}>{singleAttemptChip}</span> : null}
                    {(nodeType === "file_upload" || nodeType === "file_download") && showPayloads ? <StepFilePreview step={single} /> : null}
                    <StepIO
                      step={single}
                      showHeader={false}
                      showPayloads={showPayloads}
                      runCreator={runCreator}
                      nodeNames={nodeNames}
                      actions={actionsFor(single.id)}
                      runSteps={steps}
                    />
                  </>
                ) : (
                  <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label={t("workflow.inspector.executionsOf", "Executions of {{label}}", { label: nodeLabel })}>
                    {executions.map((step) => {
                      const expanded = isExecutionExpanded(step.id, latestStepId, overrides);
                      const chip = statusChip(step.status);
                      const attemptChip = attemptChipLabel(step.attempt);
                      const Chevron = expanded ? ChevronDown : ChevronRight;
                      return (
                        <li
                          key={step.id}
                          className="rounded-[10px] border border-solid border-[var(--border-subtle)]"
                        >
                          <button
                            type="button"
                            onClick={() => toggle(step.id, expanded)}
                            aria-expanded={expanded}
                            className={cn(
                              "flex w-full cursor-pointer items-center gap-2 px-2.5 py-2 text-left transition-colors duration-fast ease-out hover:bg-[var(--bg-secondary)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                              expanded ? "rounded-t-[9px]" : "rounded-[9px]",
                            )}
                          >
                            <Chevron className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
                            <Tooltip label={chip.label}>
                              <span
                                className={cn(
                                  "size-2 shrink-0 rounded-full",
                                  step.status === "running" && "motion-safe:animate-pulse",
                                )}
                                style={{ backgroundColor: chip.color }}
                                aria-hidden
                              />
                            </Tooltip>
                            <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-[var(--text-primary)]">
                              {executionRowLabel(step.loopIndex)}
                            </span>
                            {attemptChip ? <span className={MUTED_CHIP_CLASS}>{attemptChip}</span> : null}
                            {step.durationMs != null ? (
                              <span className="shrink-0 text-[12px] font-medium text-[var(--text-secondary)] tabular-nums">
                                {formatDurationMs(step.durationMs)}
                              </span>
                            ) : null}
                          </button>
                          {expanded ? (
                            <div className="border-t border-solid border-[var(--border-subtle)] px-2.5 py-2">
                              {(nodeType === "file_upload" || nodeType === "file_download") && showPayloads ? <StepFilePreview step={step} /> : null}
                              <StepIO
                                step={step}
                                showHeader={false}
                                showPayloads={showPayloads}
                                runCreator={runCreator}
                                nodeNames={nodeNames}
                                actions={actionsFor(step.id)}
                                runSteps={steps}
                              />
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </PanelSection>
            ),
            discarded: actionGroups.orphaned.length > 0 ? (
              <PanelSection label={t("workflow.inspector.fromDiscarded", "From a discarded execution")}>
                <ToolCallList
                  bare
                  actions={actionGroups.orphaned}
                  showPayloads={showPayloads}
                  ariaLabel={t("workflow.inspector.discardedToolCalls", "Tool calls from a discarded execution of {{label}}", { label: nodeLabel })}
                />
              </PanelSection>
            ) : null,
          }}
        />
      </OverlayScrollArea>
    </div>
  );
}
