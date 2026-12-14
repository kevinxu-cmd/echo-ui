import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CircleAlert, Columns2, History, Workflow } from "lucide-react";

import { useTimeZone } from "~/hooks/use-time-zone";
import { Button } from "~/components/ui/atoms/button";
import { Skeleton } from "~/components/ui/atoms/skeleton";
import {
  WorkflowGraphView,
  workflowAgentNodeTitle,
  workflowTriggerPrimaryLabel,
} from "~/components/workflow/canvas";
import type { AgentPickerOption, CanvasGraph, CanvasNodeKind } from "~/components/workflow/canvas-model";
import { agentNumberMap, fileNodeTitle } from "~/components/workflow/canvas-model";
import { deserializeDefinition } from "~/components/workflow/canvas-serialize";
import {
  WorkflowEditorPanel,
  type WorkflowInspectorDescriptor,
} from "~/components/workflow/editor-panel";
import { useElementWidth } from "~/lib/use-element-width";
import { usePanelWidth } from "~/lib/panel-layout-store";
import { findWaitingStep, isTerminalRunStatus, runNumberLabel, stepDisplayName } from "~/lib/workflow-view";
import { parseReviewPayload } from "~/lib/review-payload";
import { useLocation } from "react-router";
import type { WorkflowStepUpload } from "~/lib/workflow-file-run-input";
import { NODE_TYPE_LABELS } from "~/components/workflow/step-io";
import { formatRunTimestamp } from "~/components/workflow/workflow-overview-logic";
import type { RunTab } from "~/hooks/use-run-tabs";
import { groupExecutionsByNode } from "~/lib/workflow-executions";
import type {
  RunStepAction,
  RunStepDetail,
  ToolAgent,
  WorkflowDefinition,
} from "~/lib/workflows.mappers";
import { useTranslation } from "react-i18next";
import { cn } from "~/utils/cn";
import { RunCompare, type CompareTabOption } from "./run-compare";
import { RunConsole } from "./run-console";
import { runDockState } from "./run-dock-state";
import {
  deriveEdgeOverlays,
  deriveIterationBadges,
  deriveNodeOverlays,
  type RunEdgeRef,
} from "./run-map-overlay";
import { RunNodeInspector, type RunNodeFlowRef } from "./run-node-inspector";
import { RunVerdictLine } from "./run-verdict-line";
import { OPEN_REVIEW_STATE } from "./run-toast";
import { CheckpointReviewModal, useApprovalDraft } from "~/components/workflow/checkpoint-approval-card";
import { RunOverviewPanel, FileStepActionCard, FileStepSection, type RunOverviewApproval, type RunOverviewFileUpload } from "./run-overview-panel";
import type { WorkflowConnectors } from "./use-workflow-connectors";
import { RunTabsStrip, type RunPickerItem, type RunTabItem } from "./run-tabs-strip";
import { tr } from "~/lib/tr";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { Callout } from "~/components/ui/molecules/callout";
import { EmptyState } from "~/components/ui/molecules/empty-state";

const NO_STEPS: RunStepDetail[] = [];
const NO_ACTIONS: RunStepAction[] = [];

// The run map is the heaviest thing here; memoized, it sits out re-renders it has no part in, like typing a review.
const RunMapView = memo(WorkflowGraphView);

export function runTabStripItems(tabs: readonly RunTab[], nowMs: number, timeZone: string): RunTabItem[] {
  return tabs.map((tab) => ({
    runId: tab.runId,
    label: runNumberLabel(tab.detail?.runNumber),
    sublabel: tab.detail != null ? formatRunTimestamp(nowMs, tab.detail.createdAt, timeZone) : null,
    status: tab.status ?? tab.detail?.status ?? null,
    streaming: tab.streaming,
  }));
}

export function resolveGraphVersionId(
  hostVersionId: string | null | undefined,
  runVersionId: string | null | undefined,
): string | null {
  return hostVersionId ?? runVersionId ?? null;
}

export { findWaitingStep } from "~/lib/workflow-view";

export type RunGraphFallback = {
  definition: WorkflowDefinition;
  label: string;
};

export type RunGraphSource = {
  definition: WorkflowDefinition | null;
  isFallback: boolean;
};

export function resolveRunGraphSource(
  versionsById: ReadonlyMap<string, WorkflowDefinition>,
  versionId: string | null,
  fallback: RunGraphFallback | null | undefined,
): RunGraphSource {
  const own = versionId != null ? (versionsById.get(versionId) ?? null) : null;
  if (own != null) return { definition: own, isFallback: false };
  if (fallback != null) return { definition: fallback.definition, isFallback: true };
  return { definition: null, isFallback: false };
}

export type RunNodeDescriptor = {
  label: string;
  nodeType: string;
  agentName: string | null;
  kind: CanvasNodeKind | null;
};

/**
 * Node identity for the inspector: the graph names the node when the version
 * definition has it; executions supply the backend node type and agent name.
 * A node missing from the graph (definition drift) still resolves from its
 * executions so console/error jumps never dead-end.
 */
export function resolveRunNodeDescriptor(
  graph: CanvasGraph | null,
  nodeId: string,
  executions: readonly RunStepDetail[],
): RunNodeDescriptor {
  const latest = executions.length > 0 ? executions[executions.length - 1] : null;
  const trigger = graph?.triggers.find((t) => t.id === nodeId) ?? null;
  const agent = graph?.agents.find((a) => a.id === nodeId) ?? null;
  const human = (graph?.humans ?? []).find((h) => h.id === nodeId) ?? null;
  const fileUpload = (graph?.fileUploads ?? []).find((f) => f.id === nodeId) ?? null;
  const kind: CanvasNodeKind | null = trigger ? "trigger" : agent ? "agent" : human ? "human" : fileUpload ? "file_upload" : null;
  const nodeType =
    latest?.nodeType ??
    (trigger ? "trigger" : human ? "checkpoint" : fileUpload ? (fileUpload.download ? "file_download" : "file_upload") : "agent");
  const label = trigger
    ? workflowTriggerPrimaryLabel(trigger)
    : agent
      ? workflowAgentNodeTitle(agent)
      : human
        ? tr("workflow.checkpoint", "Checkpoint")
        : fileUpload
          ? fileNodeTitle(fileUpload)
          : stepDisplayName({ nodeType, agentName: latest?.agentName });
  const rawAgentName = agent?.libraryName ?? executions.find((e) => e.agentName != null)?.agentName ?? null;
  return {
    label,
    nodeType,
    agentName: rawAgentName != null && rawAgentName !== label ? rawAgentName : null,
    kind,
  };
}

export function RunScreen({
  tabs,
  activeRunId,
  activeTab,
  onActivateRun,
  onCloseRun,
  onOpenRun,
  pickerRecent,
  pickerEmptyCopy,
  versionsById,
  graphVersionId,
  runVersionLabel,
  runVersionLabels,
  fallbackGraph = null,
  idleGraph = null,
  fallbackIsExact = false,
  missingVersionCopy,
  agentLabels,
  agentOptions,
  toolAgents,
  stripItemsOverride,
  hideRunDock = false,
  connectedProviders = null,
  onTestWorkflow,
  testDisabled,
  testDisabledReason,
  onStopRun,
  stopBusy = false,
  approvalCanDecide,
  approvalBusy,
  onApprovalDecision,
  onFileUploadDecision,
  connectors = null,
  onApprovalRerun,
  onResumeFromNode,
  showPayloads = true,
  panelOpen = true,
  onCollapsePanel,
  panelActions = null,
  panelTitle,
}: {
  tabs: RunTab[];
  activeRunId: string | null;
  activeTab: RunTab | null;
  onActivateRun: (runId: string) => void;
  onCloseRun: (runId: string) => void;
  onOpenRun: (runId: string) => void;
  pickerRecent: RunPickerItem[];
  pickerEmptyCopy: string;
  versionsById: ReadonlyMap<string, WorkflowDefinition>;
  graphVersionId?: string | null;
  runVersionLabel?: string | null;
  runVersionLabels?: Record<string, string>;
  fallbackGraph?: RunGraphFallback | null;
  /** Graph to draw when no run tab is open: the live canvas, so Run mode mirrors
   *  what the author built instead of a saved snapshot of it. Null hands the
   *  preview back to the version/fallback resolution (viewing a past version). */
  idleGraph?: RunGraphFallback | null;
  /** The host knows `fallbackGraph` is the graph this run executed (the canvas it
   *  was started from, unedited since), so drawing it is exact and the
   *  substitution notice would be a lie. */
  fallbackIsExact?: boolean;
  missingVersionCopy?: string;
  agentLabels: Record<string, string>;
  agentOptions?: AgentPickerOption[];
  toolAgents?: ToolAgent[];
  connectedProviders?: string[] | null;
  onTestWorkflow: () => void;
  testDisabled: boolean;
  testDisabledReason: string | null;
  onStopRun?: (runId: string) => void;
  stopBusy?: boolean;
  approvalCanDecide: boolean;
  approvalBusy: boolean;
  onApprovalDecision: (
    runId: string,
    stepId: string,
    decision: "approved" | "rejected",
    comment: string,
    editedInput?: string,
  ) => void;
  onFileUploadDecision?: (runId: string, stepId: string, file: WorkflowStepUpload) => void | Promise<unknown>;
  connectors?: WorkflowConnectors | null;
  onApprovalRerun: (runId: string, stepId: string, nodeIds: string[]) => void;
  onResumeFromNode?: (runId: string, nodeId: string) => void | Promise<unknown>;
  showPayloads?: boolean;
  panelOpen?: boolean;
  onCollapsePanel?: () => void;
  panelActions?: ReactNode;
  panelTitle?: string;
  stripItemsOverride?: RunTabItem[];
  hideRunDock?: boolean;
}) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const activeKey = activeTab?.runId ?? null;

  const [selection, setSelection] = useState<{ key: string | null; nodeId: string | null }>({
    key: activeKey,
    nodeId: null,
  });
  if (selection.key !== activeKey) setSelection({ key: activeKey, nodeId: null });
  const selectedNodeId = selection.key === activeKey ? selection.nodeId : null;
  const selectNode = useCallback((nodeId: string) => setSelection({ key: activeKey, nodeId }), [activeKey]);
  const selectMapNode = useCallback((_kind: CanvasNodeKind, nodeId: string) => selectNode(nodeId), [selectNode]);
  const clearSelection = () => setSelection({ key: activeKey, nodeId: null });

  const [consoleCollapsed, setConsoleCollapsed] = useState(false);

  const drawerRef = useRef<HTMLElement | null>(null);
  // Seeded with the saved width, which the map's first fit reads before any measurement lands.
  const drawerWidth = useElementWidth(drawerRef, usePanelWidth());
  const mapOcclusionPx = panelOpen ? drawerWidth : 0;

  // Compare (design doc 3.4): a view over the open tabs, not a tab of its own.
  // The pair reconciles at render time so closing a compared tab falls back to
  // the strip's order instead of a dead selection.
  const [view, setView] = useState<"trace" | "compare">("trace");
  const [dismissedReviewStepId, setDismissedReviewStepId] = useState<string | null>(null);
  // The toast's Review lands here with this state. Keyed on the navigation, so
  // each click reopens a closed review once and other navigations never do.
  const location = useLocation();
  const reviewNavigationKey =
    (location.state as Partial<typeof OPEN_REVIEW_STATE> | null)?.openReview === true ? location.key : null;
  useEffect(() => {
    if (reviewNavigationKey != null) setDismissedReviewStepId(null);
  }, [reviewNavigationKey]);
  const [comparePair, setComparePair] = useState<{ baseline: string | null; against: string | null }>(
    { baseline: null, against: null },
  );
  const canCompare = tabs.length >= 2;
  const effectiveView = canCompare ? view : "trace";
  const baselineTab =
    tabs.find((tab) => tab.runId === comparePair.baseline) ?? tabs[0] ?? null;
  const againstTab =
    tabs.find(
      (tab) => tab.runId === comparePair.against && tab.runId !== baselineTab?.runId,
    ) ??
    tabs.find((tab) => tab.runId !== baselineTab?.runId) ??
    null;

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const derivedStripItems = useMemo(() => runTabStripItems(tabs, nowMs, timeZone), [tabs, nowMs, timeZone]);
  const stripItems = stripItemsOverride ?? derivedStripItems;

  const steps = activeTab?.steps ?? NO_STEPS;
  const status = activeTab?.status ?? activeTab?.detail?.status ?? null;
  const detail = activeTab?.detail ?? null;

  const versionId = resolveGraphVersionId(graphVersionId, detail?.versionId);
  const graphSource = useMemo(
    () =>
      activeTab == null && idleGraph != null
        ? { definition: idleGraph.definition, isFallback: false }
        : resolveRunGraphSource(versionsById, versionId, fallbackGraph),
    [activeTab, idleGraph, versionsById, versionId, fallbackGraph],
  );
  const runVersionText = runVersionLabel ?? null;
  const fallbackLabel = fallbackGraph?.label ?? t("workflow.run.anotherVersion", "another version");

  const definition = graphSource.definition;
  const graph = useMemo(
    () => (definition != null ? deserializeDefinition(definition, { agentLabels }).graph : null),
    [definition, agentLabels],
  );

  const nodeNames = useMemo<Map<string, string>>(() => {
    const map = new Map<string, string>();
    if (graph == null) return map;
    const numbers = agentNumberMap(graph.agents);
    for (const a of graph.agents) {
      const num = numbers[a.id];
      map.set(a.id, a.libraryName ? `${num} · ${a.libraryName}` : num);
    }
    for (const trigger of graph.triggers) map.set(trigger.id, trigger.title ?? t("workflow.trigger", "Trigger"));
    for (const h of graph.humans ?? []) map.set(h.id, t("workflow.checkpoint", "Checkpoint"));
    for (const f of graph.fileUploads ?? []) map.set(f.id, fileNodeTitle(f));
    return map;
  }, [graph, t]);

  const byNode = useMemo(() => groupExecutionsByNode(steps), [steps]);
  const graphNodeIds = useMemo(
    () =>
      graph == null
        ? []
        : [...graph.triggers, ...graph.agents, ...(graph.humans ?? []), ...(graph.fileUploads ?? [])].map((n) => n.id),
    [graph],
  );
  const nodeOverlays = useMemo(
    () => (graph != null && status != null ? deriveNodeOverlays(steps, graphNodeIds, status) : null),
    [graph, status, steps, graphNodeIds],
  );
  const edgeRefs = useMemo<RunEdgeRef[]>(
    () => (graph == null ? [] : graph.edges.map((e) => ({ id: e.id, source: e.fromId, target: e.toId }))),
    [graph],
  );
  const edgeOverlays = useMemo(
    () => (graph != null && status != null ? deriveEdgeOverlays(edgeRefs, byNode, status) : null),
    [graph, status, edgeRefs, byNode],
  );
  const iterationBadges = useMemo(() => deriveIterationBadges(byNode), [byNode]);

  const selectedDescriptor = useMemo(
    () => (selectedNodeId != null ? resolveRunNodeDescriptor(graph, selectedNodeId, byNode.get(selectedNodeId) ?? []) : null),
    [selectedNodeId, graph, byNode],
  );

  const mapSelection = useMemo(
    () =>
      selectedNodeId != null && selectedDescriptor?.kind != null
        ? { kind: selectedDescriptor.kind, id: selectedNodeId }
        : null,
    [selectedNodeId, selectedDescriptor?.kind],
  );

  const selectedDataFlow = useMemo<{
    upstream: RunNodeFlowRef[];
    downstream: RunNodeFlowRef[];
  } | null>(() => {
    if (graph == null || selectedNodeId == null) return null;
    const toRef = (id: string): RunNodeFlowRef => ({
      id,
      label: resolveRunNodeDescriptor(graph, id, byNode.get(id) ?? []).label,
      executed: (byNode.get(id) ?? []).length > 0,
    });
    const dedupe = (ids: string[]) => [...new Set(ids)].map(toRef);
    const upstream = dedupe(
      graph.edges.filter((edge) => edge.toId === selectedNodeId).map((edge) => edge.fromId),
    );
    const downstream = dedupe(
      graph.edges.filter((edge) => edge.fromId === selectedNodeId).map((edge) => edge.toId),
    );
    if (upstream.length === 0 && downstream.length === 0) return null;
    return { upstream, downstream };
  }, [graph, selectedNodeId, byNode]);

  const dock = runDockState({
    status: activeTab?.status ?? null,
    canMutate: approvalCanDecide,
    busy: stopBusy,
    startDisabled: testDisabled,
  });
  const stopRunId = activeTab?.runId ?? null;
  const stopActiveRun = useMemo(
    () => (onStopRun != null && stopRunId != null ? () => onStopRun(stopRunId) : undefined),
    [onStopRun, stopRunId],
  );

  const waitingStep = useMemo(() => findWaitingStep(steps), [steps]);
  // One decision in progress per waiting step, shared by the card, the dialog and the node.
  const [approvalDraft, updateApprovalDraft] = useApprovalDraft(waitingStep?.id ?? null);
  const isFileUploadWaiting =
    waitingStep?.nodeType === "file_upload" || waitingStep?.nodeType === "file_download" || waitingStep?.nodeType === "agent";
  const isEmailWaiting = useMemo(
    () => parseReviewPayload(waitingStep?.inputData)?.format === "email",
    [waitingStep?.inputData],
  );
  // Read when the node decides, so typing a comment does not hand the map a new approval.
  const commentRef = useRef(approvalDraft.comment);
  commentRef.current = approvalDraft.comment;
  const nodeApproval = useMemo(
    () =>
      activeTab != null && !activeTab.loadFailed && waitingStep != null && !isFileUploadWaiting
        ? {
            nodeId: waitingStep.nodeId,
            canDecide: approvalCanDecide,
            busy: approvalBusy,
            onDecide: (decision: "approved" | "rejected") =>
              onApprovalDecision(activeTab.runId, waitingStep.id, decision, commentRef.current),
            // An email is never approved unseen: the node reopens its review instead.
            onReview: isEmailWaiting ? () => setDismissedReviewStepId(null) : undefined,
          }
        : null,
    [activeTab, waitingStep, isFileUploadWaiting, approvalCanDecide, approvalBusy, onApprovalDecision, isEmailWaiting],
  );
  const approval = useMemo<RunOverviewApproval | null>(
    () =>
      activeTab != null && !activeTab.loadFailed && waitingStep != null && !isFileUploadWaiting
        ? {
            step: waitingStep,
            canDecide: approvalCanDecide,
            busy: approvalBusy,
            onDecision: (stepId, decision, comment, editedInput) =>
              onApprovalDecision(activeTab.runId, stepId, decision, comment, editedInput),
            onRerun: (stepId, nodeIds) => onApprovalRerun(activeTab.runId, stepId, nodeIds),
            onOpenReview: () => setDismissedReviewStepId(null),
            draft: approvalDraft,
            onDraftChange: updateApprovalDraft,
          }
        : null,
    [
      activeTab,
      waitingStep,
      isFileUploadWaiting,
      approvalCanDecide,
      approvalBusy,
      onApprovalDecision,
      onApprovalRerun,
      approvalDraft,
      updateApprovalDraft,
    ],
  );
  const fileUploadAction: RunOverviewFileUpload | null =
    activeTab != null && !activeTab.loadFailed && waitingStep != null && isFileUploadWaiting && onFileUploadDecision
      ? {
          step: waitingStep,
          canDecide: approvalCanDecide,
          busy: approvalBusy,
          onUpload: (stepId, file) =>
            onFileUploadDecision(activeTab.runId, stepId, file),
          connectors,
        }
      : null;

  const showReview =
    approval != null &&
    approval.canDecide &&
    approval.step.inputData != null &&
    approval.step.id !== dismissedReviewStepId;

  const activeRunStatus = activeTab?.status ?? activeTab?.detail?.status ?? null;
  const inspector: WorkflowInspectorDescriptor | null =
    activeTab != null && !activeTab.loadFailed && selectedNodeId != null && selectedDescriptor != null
      ? {
          title: selectedDescriptor.label,
          kindLabel: NODE_TYPE_LABELS[selectedDescriptor.nodeType]
            ? t(NODE_TYPE_LABELS[selectedDescriptor.nodeType])
            : t("workflow.run", "Run"),
          content: (
            <>
              {fileUploadAction != null && selectedNodeId === fileUploadAction.step.nodeId && fileUploadAction.canDecide ? (
                <FileStepSection step={fileUploadAction.step} nodeName={selectedDescriptor.label} canDecide>
                  <FileStepActionCard
                    step={fileUploadAction.step}
                    submitting={fileUploadAction.busy}
                    onUpload={fileUploadAction.onUpload}
                    connectors={fileUploadAction.connectors}
                  />
                </FileStepSection>
              ) : null}
              <RunNodeInspector
                runId={activeTab.runId}
                nodeId={selectedNodeId}
                nodeLabel={selectedDescriptor.label}
                nodeType={selectedDescriptor.nodeType}
                agentName={selectedDescriptor.agentName}
                executions={byNode.get(selectedNodeId) ?? NO_STEPS}
                actions={detail?.actions ?? NO_ACTIONS}
                showPayloads={showPayloads}
                runCreator={detail}
                nodeNames={nodeNames}
                dataFlow={selectedDataFlow}
                onSelectNode={selectNode}
                runInput={activeTab.detail?.input ?? null}
                onRunFromHere={
                  onResumeFromNode != null &&
                  approvalCanDecide &&
                  activeRunStatus != null &&
                  isTerminalRunStatus(activeRunStatus) &&
                  (byNode.get(selectedNodeId)?.length ?? 0) > 0
                    ? () => onResumeFromNode(activeTab.runId, selectedNodeId)
                    : undefined
                }
                runFromHereBusy={stopBusy}
                steps={steps}
              />
            </>
          ),
        }
      : null;

  const overview =
    activeTab == null ? (
      <EmptyState size="compact" title={t("workflow.run.openRunToSee", "Open a run to see its record.")} />
    ) : activeTab.loadFailed ? (
      <EmptyState size="compact" title={t("workflow.run.couldntLoad", "Couldn't load this run.")} />
    ) : (
      <RunOverviewPanel
        detail={detail}
        steps={steps}
        status={activeTab.status}
        runError={activeTab.runError}
        streaming={activeTab.streaming}
        onSelectNode={selectNode}
        approval={approval}
        fileUploadAction={fileUploadAction}
        showPayloads={showPayloads}
        versionLabel={runVersionText}
        onOpenRun={onOpenRun}
        nodeNames={nodeNames}
      />
    );

  return (
    <section
      aria-label={t("workflow.run.traces", "Run traces")}
      className="flex min-h-0 min-w-0 flex-1 gap-[4px] self-stretch overflow-hidden"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
        <RunTabsStrip
          tabs={stripItems}
          activeRunId={activeRunId}
          onActivate={onActivateRun}
          onClose={onCloseRun}
          picker={{ recent: pickerRecent, emptyCopy: pickerEmptyCopy, onPick: onOpenRun }}
          trailing={
            canCompare ? (
              <button
                type="button"
                aria-pressed={effectiveView === "compare"}
                onClick={() => setView((prev) => (prev === "compare" ? "trace" : "compare"))}
                className={cn(
                  "mb-[3px] flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-[8px] px-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                  effectiveView === "compare"
                    ? "bg-[var(--accent-blue-tint)] text-[var(--accent-blue)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]",
                )}
              >
                <Columns2 className="size-3.5" strokeWidth={2} aria-hidden />
                {t("workflow.run.compare", "Compare")}
                <span className="tabular-nums">{tabs.length}</span>
              </button>
            ) : undefined
          }
        />

        {activeTab == null ? (
          graph != null ? (
            // No run open: draw the workflow itself (the version being viewed,
            // or the host's fallback definition) instead of a placeholder, so
            // Run mode is never a blank page. The dock's Run button is the
            // front door; starting a run opens a tab and this becomes the real
            // trace.
            <div className="relative min-h-0 flex-1">
              <WorkflowGraphView
                className="absolute inset-0"
                // Match the trace map so entering a run does not reshuffle.
                compactSpacing
                triggers={graph.triggers ?? []}
                agents={graph.agents ?? []}
                humans={graph.humans ?? []}
                fileUploads={graph.fileUploads ?? []}
                edges={graph.edges ?? []}
                agentOptions={agentOptions}
                toolAgents={toolAgents}
                connectedProviders={connectedProviders}
                {...(hideRunDock
                  ? {}
                  : { onRun: onTestWorkflow, runDisabled: dock.runDisabled, running: dock.running })}
                rightOcclusionPx={mapOcclusionPx}
              />
            </div>
          ) : (
            // Last resort only: no run open AND no definition to draw, i.e. a
            // workflow with nothing built in it yet. The drawer floats over the
            // slot's right edge, so the state centres in what is left visible.
            <div className="flex min-h-0 flex-1 p-2" style={{ paddingRight: mapOcclusionPx + 8 }}>
              <EmptyState
                surface="dashed"
                className="flex-1"
                icon={<Workflow />}
                title={t("workflow.run.noStepsYet", "This workflow has no steps yet.")}
                actions={
                  // The primary variant is deliberate: Run mode is where runs start
                  // now, so this is the front door and should look like one.
                  <Tooltip label={testDisabledReason ?? undefined}>
                    <Button
                      size="sm"
                      onClick={onTestWorkflow}
                      disabled={testDisabled}
                      className="rounded-[10px]"
                    >
                      {t("workflow.run.runWorkflow", "Run workflow")}
                    </Button>
                  </Tooltip>
                }
              />
            </div>
          )
        ) : activeTab.loadFailed ? (
          <EmptyState
            className="min-h-0 flex-1"
            style={{ paddingRight: mapOcclusionPx + 24 }}
            icon={<CircleAlert />}
            title={t("workflow.run.couldntLoadDeleted", "Couldn't load this run - it may have been deleted.")}
            actions={
              <Button
                variant="outline"
                size="sm"
                onClick={() => onCloseRun(activeTab.runId)}
                className="rounded-[10px]"
              >
                {t("workflow.run.closeTab", "Close tab")}
              </Button>
            }
          />
        ) : effectiveView === "compare" && baselineTab != null && againstTab != null ? (
          <RunCompare
            options={tabs.map((tab): CompareTabOption => {
              // Run name + version: two reruns of one version are different runs
              // and the picker has to let you tell them apart.
              const version = runVersionLabels?.[tab.runId] ?? null;
              const name = runNumberLabel(tab.detail?.runNumber);
              return {
                runId: tab.runId,
                label: version != null ? `${name} · ${version}` : name,
              };
            })}
            baseline={baselineTab}
            against={againstTab}
            versionLabels={runVersionLabels}
            onBaselineChange={(runId) =>
              setComparePair((prev) => ({ ...prev, baseline: runId }))
            }
            onAgainstChange={(runId) => setComparePair((prev) => ({ ...prev, against: runId }))}
          />
        ) : (
          <>
            <RunVerdictLine
              status={activeTab.status ?? detail?.status ?? null}
              runError={activeTab.runError}
              steps={steps}
              detail={detail}
              nowMs={nowMs}
              versionLabel={runVersionText}
              resolveNodeLabel={(nodeId) =>
                resolveRunNodeDescriptor(graph, nodeId, byNode.get(nodeId) ?? []).label
              }
              onSelectNode={selectNode}
            />
            <div className="relative min-h-0 flex-1" aria-busy={detail == null}>
              {detail == null ? (
                <Skeleton
                  shape="block"
                  className="absolute inset-0 h-auto w-auto rounded-none bg-[var(--bg-secondary)]"
                />
              ) : graph == null ? (
                // Fills the map's slot, so it carries the map's surface.
                <EmptyState
                  role="status"
                  className="absolute inset-0 bg-[var(--bg-primary)]"
                  style={{ paddingRight: mapOcclusionPx + 24 }}
                  icon={<History />}
                  title={
                    missingVersionCopy ??
                    t("workflow.run.missingVersion", "This run's version isn't in this draft's history.")
                  }
                />
              ) : (
                <>
                <RunMapView
                  className="absolute inset-0"
                  // Run cards expand with their payloads, and the stored
                  // positions only guarantee separation at the collapsed size.
                  compactSpacing
                  triggers={graph.triggers ?? []}
                  agents={graph.agents ?? []}
                  humans={graph.humans ?? []}
                  fileUploads={graph.fileUploads ?? []}
                  edges={graph.edges ?? []}
                  agentOptions={agentOptions}
                  toolAgents={toolAgents}
                  connectedProviders={connectedProviders}
                  // Node cards show what each step actually did; the drawer
                  // keeps the fuller per-execution view.
                  executionSteps={steps}
                  showRunPayloads={showPayloads}
                  nodeOverlays={nodeOverlays}
                  edgeOverlays={edgeOverlays}
                  iterationBadges={iterationBadges}
                  checkpointApproval={nodeApproval}
                  selected={mapSelection}
                  onSelectNode={selectMapNode}
                  rightOcclusionPx={mapOcclusionPx}
                  {...(hideRunDock
                    ? {}
                    : {
                        onRun: onTestWorkflow,
                        runDisabled: dock.runDisabled,
                        running: dock.running,
                        onStop: stopActiveRun,
                        stopDisabled: dock.stopDisabled,
                        stopping: stopBusy,
                      })}
                />
                {graphSource.isFallback && !fallbackIsExact ? (
                  // pointer-events-none: a persistent notice must never eat a
                  // click meant for a node underneath it. It centres in the part
                  // of the map the drawer does not cover.
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center p-3"
                    style={{ paddingRight: mapOcclusionPx + 12 }}
                  >
                    <Callout tone="warning" className="max-w-full">
                      {runVersionText != null
                        ? t(
                            "workflow.run.fallbackNoticeVersion",
                            "Showing {{label}}, not the {{version}} this run executed. Node states may not line up.",
                            { label: fallbackLabel, version: runVersionText },
                          )
                        : t("workflow.run.fallbackNotice", "Showing {{label}}. Node states may not line up.", {
                            label: fallbackLabel,
                          })}
                    </Callout>
                  </div>
                ) : null}
                </>
              )}
            </div>
            <div
              className={cn(
                "shrink-0 border-t border-solid border-[var(--border-subtle)]",
                !consoleCollapsed && "h-[33%] min-h-[160px]",
              )}
            >
              <RunConsole
                detail={detail}
                steps={steps}
                status={activeTab.status}
                streamNotes={activeTab.streamNotes}
                nodeNames={nodeNames}
                onSelectNode={selectNode}
                collapsed={consoleCollapsed}
                onToggleCollapsed={() => setConsoleCollapsed((v) => !v)}
              />
            </div>
          </>
        )}
      </div>

      <WorkflowEditorPanel
        open={panelOpen}
        asideRef={drawerRef}
        collapsible={onCollapsePanel != null}
        onCollapse={onCollapsePanel ?? (() => {})}
        headerActions={panelActions}
        title={panelTitle}
        inspector={inspector}
        onBackToOverview={clearSelection}
        overview={overview}
      />
      {showReview ? (
        <CheckpointReviewModal
          key={approval.step.id}
          step={approval.step}
          steps={steps}
          submitting={approval.busy}
          draft={approval.draft}
          onDraftChange={approval.onDraftChange}
          onDecide={(decision, editedInput) => {
            setDismissedReviewStepId(approval.step.id);
            approval.onDecision(approval.step.id, decision, approval.draft.comment, editedInput);
          }}
          onClose={() => setDismissedReviewStepId(approval.step.id)}
        />
      ) : null}
    </section>
  );
}
