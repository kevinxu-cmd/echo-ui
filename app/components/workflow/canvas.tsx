/**
 * Workflow design canvas — extracted from the retired `/workflow-builder` route
 * (`routes/api.workflow.tsx`) as a reusable component. Owns the full editing
 * surface: dot-grid world with pan/zoom, trigger/agent nodes with drag +
 * collision nudge, edge drawing (downstream & upstream wires, cycle guard),
 * inspector panels, bottom toolbar, and live canvas Run (draft node-test).
 *
 * The host route owns persistence and the graph/selection/camera store (see
 * `canvas-state.ts`); it passes `store` in as a prop (single panel host can
 * react to selection) and receives every graph mutation through
 * `onGraphChange`. Live Run calls host `onPrepareLiveRun` + `onTestAgentNode`
 * so agents execute for real.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, createContext, type MutableRefObject, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { createPortal } from "react-dom";
import {
  AlarmClock,

  Bot,
  Braces,
  Check,
  Database,
  CircleDashed,
  TextCursorInput,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ChevronsDownUp,
  ChevronsRight,
  ChevronsUpDown,
  Clock4,
  Fullscreen,
  Globe,
  Radio,
  LineChart,

  type LucideIcon,
  Minimize2,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Redo2,
  Scan,
  Shrink,
  Slash,
  Square,
  Trash2,
  TriangleAlert,
  Undo2,
  Upload,
  UserCheck,
  Webhook,

  Zap,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { agentNumberMap, CANVAS_WORLD_PX, fileNodeTitle, fileUploadPresetLocation } from "~/components/workflow/canvas-model";
import { EdgeComet } from "~/components/workflow/edge-comet";
import {
  workflowAllNodeKeys,
  workflowAllNodesExpanded,
  workflowSetNodeExpanded,
  workflowToggleAllExpanded,
} from "~/components/workflow/canvas-expand-all";
import {
  WORKFLOW_EMPTY_NODE_KEY_SET,
  workflowNodeKeySetsEqual,
  workflowNodeKeysInRect,
  workflowPruneNodeKeys,
  workflowToggleNodeKey,
} from "~/components/workflow/canvas-multi-select";
import {
  cameraCenteredOn,
  clientPointToWorld,
  fitView,
  shouldRefitGraph,
  viewportCenterWorld,
  visibleViewportStrip,
  visibleViewportWidth,
  wheelZoomFactor,
  type CanvasCamera,
  type CanvasPan,
} from "~/components/workflow/canvas-coords";
import {
  compactLayout,
  compactTweenEase,
  layoutsMatch,
  nodePositionsSignature,
  tweenLayout,
  COMPACT_TWEEN_MS,
} from "~/components/workflow/canvas-compact";
import { WorkflowCanvasMinimap } from "~/components/workflow/canvas-minimap";
import {
  findUnreachableNodes,
  type PortSide,
  type WireFrom,
  type WorkflowCanvasStore,
} from "~/components/workflow/canvas-state";
import {
  WIRE_DROP_NODE_SLACK,
  workflowEdgesWithWireCompleted,
  workflowNodeKey,
  workflowPointInNodeRect,
  workflowWireDropTarget,
  workflowWireSource,
  type WireDropTarget,
  type WireNodeRect,
} from "~/components/workflow/canvas-wire";
import type { PaletteDragPayload } from "~/components/workflow/palette-model";
import {
  WORKFLOW_PALETTE_GUTTER_PX,
  WORKFLOW_PALETTE_WIDTH_PX,
  WorkflowPaletteSidebar,
} from "~/components/workflow/palette-sidebar";
import { VersionBadge } from "~/components/workflow/palette-my-agents";
import { ModelLogo } from "~/components/agent/model-picker-cascade";
import {
  buildToolAgentInfoById,
  buildWorkflowLibraryOptions,
} from "~/components/workflow/workflow-picker-options";
import {
  workflowRunExecutionRows,
  workflowRunStepErrorLine,
  workflowRunStepMetaLine,
} from "~/components/workflow/run/run-node-executions";
import { ProviderIcon } from "~/components/icons/provider-icon";
import { Button } from "~/components/ui/atoms/button";
import { useOverlayContainer } from "~/components/ui/atoms/portal";
import { Spinner } from "~/components/ui/atoms/spinner";
import { groupExecutionsByNode } from "~/lib/workflow-executions";
import { weekdayShort } from "~/components/workflow/workflow-overview-logic";
import { useElementWidth } from "~/lib/use-element-width";
import {
  MENU_ROW_CLASS,
  MENU_SEPARATOR_CLASS,
  MENU_SURFACE_CLASS,
  MENU_TRAILING_ICON_CLASS,
} from "~/components/ui/molecules/menu";
import { cn } from "~/utils/cn";
import type {
  AgentPickerOption,
  CanvasAgent,
  CanvasFileUpload,
  CanvasGraph,
  CanvasHuman,
  CanvasNodeKind,
  CanvasTrigger,
  FanOutOnFailure,
  JoinMergeStrategy,
  TriggerDefinition,
  TriggerDefinitionPatch,
  TriggerPickerKind,
  WorkflowEdge,
  WorkflowLibraryAgentOption,
} from "~/components/workflow/canvas-model";
import { defaultsForTriggerKind } from "~/components/workflow/canvas-model";
import type { WorkflowGraphActions } from "~/components/workflow/use-workflow-graph-actions";
import type { ToolAgent } from "~/lib/workflows.mappers";
import type { RunStepDetail } from "~/lib/workflows.mappers";
import type { RunEdgeOverlay, RunNodeOverlay } from "~/components/workflow/run/run-map-overlay";
import { timeZoneSelectOptions, type TimeZoneOption } from "~/utils/time-zones";
import { tr } from "~/lib/tr";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { isImeComposing } from "~/lib/keyboard";

export type { WorkflowLibraryAgentOption } from "~/components/workflow/canvas-model";

/** Authenticated API-trigger invoke URL from the host (null until the workflow is published). */
export const WorkflowApiInvokeContext = createContext<{
  runsUrl: string | null;
  webhookUrl: string | null;
  hasWebhookToken: boolean;
  webhookTokenRedacted: string | null;
  onGenerateWebhookSecret: (() => void) | null;
  generatingWebhookSecret: boolean;
}>({
  runsUrl: null,
  webhookUrl: null,
  hasWebhookToken: false,
  webhookTokenRedacted: null,
  onGenerateWebhookSecret: null,
  generatingWebhookSecret: false,
});

/** Empty string for an unset value - callers omit the row/block rather than
 *  print a placeholder dash for something the engine never recorded. */
function truncateNodeIo(value: string | null | undefined, max = 220): string {
  const trimmed = value?.trim() ?? "";
  if (trimmed.length === 0) return "";
  return trimmed.length > max ? `${trimmed.slice(0, max)}…` : trimmed;
}

function stepForCanvasNode(
  steps: RunStepDetail[] | null | undefined,
  nodeId: string,
): RunStepDetail | null {
  if (!steps?.length) return null;
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step?.nodeId === nodeId) return step;
  }
  return null;
}

/** Every execution of one node, oldest first; null when the node never ran. */
function executionsForCanvasNode(
  byNode: ReadonlyMap<string, RunStepDetail[]>,
  nodeId: string,
): RunStepDetail[] | null {
  const executions = byNode.get(nodeId);
  return executions != null && executions.length > 0 ? executions : null;
}

/**
 * Best-effort output field names from a finished step (JSON object keys), else
 * empty. Pills are only ever derived from real run output - the node's declared
 * shape is not a referenceable template variable, so there is no static fallback.
 */
export function workflowNodeOutputPills(value: string | null | undefined): string[] {
  if (value == null || value.trim() === "") return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const keys = Object.keys(parsed as Record<string, unknown>).filter((k) => k.length > 0);
      if (keys.length > 0) return keys.slice(0, 8);
    }
  } catch {
    // plain text — no structured keys
  }
  return [];
}

function triggerKindLabel(kind: NonNullable<TriggerDefinition["triggerAddKind"]>): string {
  if (kind === "schedule") return tr("workflow.schedule", "Schedule");
  if (kind === "api") return tr("workflow.triggerLabel", "Trigger");
  if (kind === "webhook") return tr("workflow.webhook", "Webhook");
  if (kind === "file_upload") return tr("workflow.fileUpload", "File upload");
  if (kind === "event") return tr("workflow.event", "Event");
  if (kind === "manual") return tr("workflow.manual", "Manual");
  return tr("workflow.triggerLabel", "Trigger");
}

/**
 * Expanded-node summary content.
 *
 * Every builder below is pure so `canvas-node-rows.test.ts` can cover it without
 * rendering the canvas. The rule they all obey: a row exists only when it says
 * something the collapsed card does not already show, and an unset field yields
 * no row rather than a placeholder value.
 */
export type WorkflowNodeSummaryRow = { label: string; value: string };

function workflowMergeStrategyLabel(strategy: JoinMergeStrategy): string {
  if (strategy === "concatenate") return tr("workflow.concatenate", "Concatenate");
  if (strategy === "json_object") return tr("workflow.jsonObject", "JSON object");
  if (strategy === "first_completed") return tr("workflow.firstCompleted", "First completed");
  return strategy;
}

function workflowOnFailureLabel(onFailure: FanOutOnFailure): string {
  if (onFailure === "fail_fast") return tr("workflow.failFast", "Fail fast");
  if (onFailure === "continue") return tr("workflow.continueLabel", "Continue");
  return onFailure;
}

function workflowPolicyRows(
  mergeStrategy: JoinMergeStrategy | undefined,
  onFailure: FanOutOnFailure | undefined,
): WorkflowNodeSummaryRow[] {
  const rows: WorkflowNodeSummaryRow[] = [];
  if (mergeStrategy) {
    rows.push({ label: tr("workflow.merge", "Merge"), value: workflowMergeStrategyLabel(mergeStrategy) });
  }
  if (onFailure) {
    rows.push({ label: tr("workflow.onFailure", "On failure"), value: workflowOnFailureLabel(onFailure) });
  }
  return rows;
}

/** A subtitle that only repeats the title is dropped. */
export function workflowNodeSummaryShowsSubtitle(
  title: string,
  subtitle: string | null | undefined,
): boolean {
  const sub = subtitle?.trim() ?? "";
  if (sub.length === 0) return false;
  return sub.toLowerCase() !== title.trim().toLowerCase();
}

/** The expanded block is skipped entirely when it would render nothing. */
export function workflowNodeSummaryHasExpandedContent(
  rows: WorkflowNodeSummaryRow[],
  outputPills: string[],
  runStep: RunStepDetail | null | undefined,
  emptyNote?: string | null,
): boolean {
  if (rows.length > 0 || outputPills.length > 0 || runStep != null) return true;
  return (emptyNote?.trim().length ?? 0) > 0;
}

export type WorkflowAgentSummaryInput = {
  /** A library agent is linked (`assigned` plus a resolved `libraryName`). */
  linked: boolean;
  model?: string | null;
  /** Tool-agent total action count. */
  toolCount?: number | null;
  enabledToolIds?: string[];
  promptOverride?: string | null;
  nodeInput?: string | null;
  outputFormat?: string | null;
  /** Triggers embedded on the agent node itself (no separate trigger node). */
  definitions?: TriggerDefinition[];
  mergeStrategy?: JoinMergeStrategy;
  onFailure?: FanOutOnFailure;
};

export function workflowAgentActiveToolCount(
  input: Pick<WorkflowAgentSummaryInput, "toolCount" | "enabledToolIds">,
): number | null {
  if (input.toolCount == null) return null;
  return input.enabledToolIds?.length ?? 0;
}

/** Agent card second line - `undefined` when nothing beyond the title is known. */
export function workflowAgentNodeSubtitle(input: WorkflowAgentSummaryInput): string | undefined {
  if (!input.linked) return tr("workflow.linkAnAgent", "Link an agent from the library");
  const model = input.model?.trim();
  if (model) return model;
  const activeToolCount = workflowAgentActiveToolCount(input);
  if (activeToolCount != null) {
    return tr("workflow.activeToolCount", "{{count}} tools", { count: activeToolCount });
  }
  const outputFormat = input.outputFormat?.trim();
  if (outputFormat) return tr("workflow.formatValue", "Format: {{format}}", { format: outputFormat });
  const definitions = input.definitions ?? [];
  if (definitions.some((d) => d.triggerAddKind)) {
    return workflowAgentEmbeddedTriggerSummary(definitions);
  }
  return undefined;
}

export function workflowAgentSummaryRows(
  input: WorkflowAgentSummaryInput,
): WorkflowNodeSummaryRow[] {
  // The subtitle stays visible while expanded, so whichever field it already
  // displays must not reappear as a row.
  const subtitle = workflowAgentNodeSubtitle(input);
  const rows: WorkflowNodeSummaryRow[] = [];
  const enabledCount = input.enabledToolIds?.length ?? 0;
  const activeToolCount = workflowAgentActiveToolCount(input);
  if (activeToolCount != null && input.toolCount != null) {
    const subtitleShowsToolCount =
      subtitle === tr("workflow.activeToolCount", "{{count}} tools", { count: activeToolCount });
    if (!subtitleShowsToolCount || enabledCount !== input.toolCount) {
      rows.push({
        label: tr("workflow.tools", "Tools"),
        value: tr("workflow.toolsEnabled", "{{enabled}}/{{total}} enabled", { enabled: enabledCount, total: input.toolCount }),
      });
    }
  }
  const promptOverride = input.promptOverride?.trim();
  if (promptOverride) {
    rows.push({ label: tr("workflow.systemPrompt", "System prompt"), value: truncateNodeIo(promptOverride, 80) });
  }
  const nodeInput = input.nodeInput?.trim();
  if (nodeInput) rows.push({ label: tr("workflow.input", "Input"), value: truncateNodeIo(nodeInput, 80) });
  const outputFormat = input.outputFormat?.trim();
  if (outputFormat && subtitle !== tr("workflow.formatValue", "Format: {{format}}", { format: outputFormat })) {
    rows.push({ label: tr("workflow.outputFormat", "Output format"), value: outputFormat });
  }
  const definitions = input.definitions ?? [];
  if (definitions.some((d) => d.triggerAddKind)) {
    const embeddedSummary = workflowAgentEmbeddedTriggerSummary(definitions);
    if (subtitle !== embeddedSummary) {
      rows.push({ label: tr("workflow.embeddedTrigger", "Embedded trigger"), value: embeddedSummary });
    }
  }
  rows.push(...workflowPolicyRows(input.mergeStrategy, input.onFailure));
  return rows;
}

export function workflowTriggerSummaryRows(trigger: CanvasTrigger): WorkflowNodeSummaryRow[] {
  const definitions = trigger.definitions ?? [];
  const kinds = definitions
    .map((d) => d.triggerAddKind)
    .filter((k): k is NonNullable<TriggerDefinition["triggerAddKind"]> => k != null);
  const kindSet = new Set(kinds);

  const rows: WorkflowNodeSummaryRow[] = [];
  // A single configured trigger is already the card title; naming the kinds only
  // adds anything once the node carries more than one.
  if (kinds.length > 1) {
    rows.push({ label: tr("workflow.triggers", "Triggers"), value: [...kindSet].map(triggerKindLabel).join(", ") });
  }
  const scheduleDefs = definitions.filter((d) => d.triggerAddKind === "schedule");
  if (scheduleDefs.length > 2) {
    rows.push({
      label: tr("workflow.schedule", "Schedule"),
      value: scheduleDefs
        .map((d) => (workflowHasScheduleConfig(d) ? workflowFormatScheduleSummary(d) : tr("workflow.notConfigured", "Not configured")))
        .join(" · "),
    });
  }
  if (kindSet.has("api")) {
    rows.push({ label: tr("workflow.triggerLabel", "Trigger"), value: tr("workflow.triggerUnsupported", "Unsupported - remove and re-add as Webhook or Schedule") });
  }
  if (kindSet.has("webhook")) {
    rows.push({ label: tr("workflow.webhook", "Webhook"), value: tr("workflow.webhookPostHint", "POST + x-webhook-secret (generate in draft)") });
  }
  if (kindSet.has("file_upload")) {
    rows.push({ label: tr("workflow.fileUpload", "File upload"), value: tr("workflow.attachFileWhenRun", "Attach a file when you Run") });
  }
  if (kindSet.has("manual")) {
    rows.push({ label: tr("workflow.manual", "Manual"), value: tr("workflow.startFromRunMode", "Start it yourself from Run mode") });
  }
  const repoFilters = definitions
    .filter((d) => d.triggerAddKind === "event")
    .map((d) => d.eventRepoFilter?.trim() ?? "")
    .filter((v) => v.length > 0);
  if (repoFilters.length > 0) {
    rows.push({ label: tr("workflow.repoFilter", "Repo filter"), value: [...new Set(repoFilters)].join(", ") });
  }
  rows.push(...workflowPolicyRows(undefined, trigger.onFailure));
  return rows;
}

export function workflowHumanSummaryRows(
  human: Pick<CanvasHuman, "prompt" | "mergeStrategy" | "onFailure">,
): WorkflowNodeSummaryRow[] {
  const rows: WorkflowNodeSummaryRow[] = [];
  const prompt = human.prompt?.trim();
  if (prompt) rows.push({ label: tr("workflow.instructions", "Instructions"), value: truncateNodeIo(prompt, 80) });
  rows.push(...workflowPolicyRows(human.mergeStrategy, human.onFailure));
  return rows;
}

export function workflowFileUploadSummaryRows(
  fileUpload: Pick<CanvasFileUpload, "prompt" | "mergeStrategy" | "onFailure">,
): WorkflowNodeSummaryRow[] {
  const rows: WorkflowNodeSummaryRow[] = [];
  const prompt = fileUpload.prompt?.trim();
  if (prompt) rows.push({ label: tr("workflow.instructions", "Instructions"), value: truncateNodeIo(prompt, 80) });
  rows.push(...workflowPolicyRows(fileUpload.mergeStrategy, fileUpload.onFailure));
  return rows;
}

/**
 * Node detail open/closed state.
 *
 * Hosts pass `expanded` + `onExpandedChange` so one toolbar button can expand
 * every node at once; a node rendered without them (tests, isolated stories)
 * keeps its own local state and behaves exactly as it did before.
 */
function useWorkflowNodeExpanded(
  expandedProp: boolean | undefined,
  onExpandedChange: ((next: boolean) => void) | undefined,
): [boolean, () => void] {
  const [uncontrolled, setUncontrolled] = useState(false);
  const controlled = expandedProp !== undefined;
  const expanded = controlled ? expandedProp : uncontrolled;
  const toggle = useCallback(() => {
    if (controlled) onExpandedChange?.(!expanded);
    else setUncontrolled((v) => !v);
  }, [controlled, expanded, onExpandedChange]);
  return [expanded, toggle];
}

/** Props both canvas hosts hand every node so "Expand all nodes" can drive them. */
type WorkflowNodeExpansionProps = {
  /** Controlled detail state — omit to let the node own it locally. */
  expanded?: boolean;
  onExpandedChange?: (next: boolean) => void;
};

/**
 * Toolbar control that opens (or closes) the detail section of every node at
 * once. Shared by the editor canvas and the read-only graph so the published
 * Graph page and the run screens get the identical affordance in the identical
 * slot.
 */
function WorkflowExpandAllNodesButton({
  allExpanded,
  disabled,
  onToggle,
}: {
  allExpanded: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation("common");
  return (
    <CanvasIconButton
      label={allExpanded ? t("workflow.collapseAllNodes", "Collapse all nodes") : t("workflow.expandAllNodes", "Expand all nodes")}
      disabled={disabled}
      onClick={onToggle}
    >
      {allExpanded ? (
        <ChevronsDownUp className="size-5" strokeWidth={2} aria-hidden />
      ) : (
        <ChevronsUpDown className="size-5" strokeWidth={2} aria-hidden />
      )}
    </CanvasIconButton>
  );
}

/** Lyzr-style expand control — chevron next to the kebab. */
function WorkflowNodeExpandToggle({
  expanded,
  onToggle,
}: {
  expanded: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation("common");
  const Icon = expanded ? ChevronDown : ChevronRight;
  return (
    <Tooltip label={expanded ? t("workflow.collapse", "Collapse") : t("workflow.expand", "Expand")}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={expanded ? t("workflow.collapseNodeDetails", "Collapse node details") : t("workflow.expandNodeDetails", "Expand node details")}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        className="flex size-5 shrink-0 items-center justify-center rounded-[7px] text-[var(--text-secondary)] transition-colors hover:bg-[color-mix(in_srgb,var(--text-primary)_7%,transparent)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        <Icon className="size-3.5" strokeWidth={2} aria-hidden />
      </button>
    </Tooltip>
  );
}

/**
 * Lyzr-style node body: instance title + real subtitle; when expanded, key/value
 * rows and optional output pills (plus run I/O when a step exists).
 */
function WorkflowNodeSummary({
  title,
  subtitle,
  expanded,
  rows,
  outputPills = [],
  runStep,
  runExecutions = null,
  showPayloads = true,
  inputLabel,
  emptyNote = null,
  titleBadge = null,
  subtitleContent = null,
}: {
  title: string;
  /** Inline after the title, e.g. the agent's version. */
  titleBadge?: ReactNode;
  /** Drawn in place of the subtitle's text (the agent's model logo); it must carry that text as its label. */
  subtitleContent?: ReactNode;
  /** Omitted (or equal to the title) ⇒ the line is not rendered. */
  subtitle?: string;
  expanded: boolean;
  rows: WorkflowNodeSummaryRow[];
  outputPills?: string[];
  runStep?: RunStepDetail | null;
  /** Every execution of this node in the run, oldest first - a loop yields one
   *  per iteration. The I/O block still shows only the latest (`runStep`). */
  runExecutions?: RunStepDetail[] | null;
  /** False redacts the run I/O for a viewer who may not see payloads; the
   *  metadata line and the executions list stay, they carry no payload. */
  showPayloads?: boolean;
  /** Label for runStep.inputData — Human uses "To review" (agent output), not "Input". */
  inputLabel?: string;
  /** Muted line shown instead of an empty row list, so expanding still says something true. */
  emptyNote?: string | null;
}) {
  const { t } = useTranslation("common");
  const resolvedInputLabel = inputLabel ?? t("workflow.input", "Input");
  const titleClass =
    "break-words text-body font-semibold leading-[1.3] text-[var(--text-primary)] [display:-webkit-box] [-webkit-line-clamp:2] [-webkit-box-orient:vertical] [overflow:hidden]";
  const subClass =
    "text-small font-medium leading-[1.25] text-[var(--text-muted)]";
  const rowLabel =
    "text-small font-medium leading-[1.25] text-[var(--text-muted)]";
  const rowValue =
    "min-w-0 max-w-[60%] text-right text-small font-medium leading-[1.25] text-[var(--text-secondary)] [display:-webkit-box] [-webkit-line-clamp:2] [-webkit-box-orient:vertical] [overflow:hidden]";
  const microLabel =
    "text-caption font-semibold uppercase tracking-[0.04em] text-[var(--text-disabled)]";
  const ioText =
    "whitespace-pre-wrap break-words font-mono text-[11px] leading-[1.35] text-[var(--text-secondary)]";

  const runMeta = runStep ? workflowRunStepMetaLine(runStep) : null;
  const runErrorLine = runStep ? workflowRunStepErrorLine(runStep.error) : null;
  // Payloads the engine never recorded get no block at all; the metadata line
  // above already says what happened.
  const runInputText = truncateNodeIo(runStep?.inputData);
  const runOutputText = truncateNodeIo(runStep?.outputData);
  const runErrorBlock =
    runErrorLine != null ? (
      <div className="flex w-full flex-col gap-0.5">
        <span className={rowLabel}>
          {t("workflow.error", "Error")}
        </span>
        <p
          className={cn(ioText, "text-[var(--accent-red)]")}
        >
          {runErrorLine}
        </p>
      </div>
    ) : null;
  // Only a loop node has a history worth listing; a single execution is already
  // the metadata line plus the I/O above it.
  const executionRows = workflowRunExecutionRows(runExecutions);
  const showExecutions = executionRows.rows.length > 1;

  const showSubtitle = workflowNodeSummaryShowsSubtitle(title, subtitle);
  const showExpanded =
    expanded && workflowNodeSummaryHasExpandedContent(rows, outputPills, runStep, emptyNote);
  const showEmptyNote = rows.length === 0 && outputPills.length === 0 && runStep == null;

  return (
    <div className="flex w-full flex-col gap-1.5" aria-label={t("workflow.nodeSummary", "Node summary")}>
      <div className="flex w-full flex-col gap-0.5">
        <p className={titleClass}>
          {title}
          {titleBadge ? <span className="ml-1.5 inline-block align-[2px]">{titleBadge}</span> : null}
        </p>
        {showSubtitle ? (
          <p
            className={`${subClass} [display:-webkit-box] [-webkit-line-clamp:2] [-webkit-box-orient:vertical] [overflow:hidden]`}
          >
            {subtitleContent ?? subtitle}
          </p>
        ) : null}
      </div>
      {showExpanded ? (
        <div className="flex w-full flex-col gap-1.5 border-t border-solid border-[var(--color-border-subtle)] pt-1.5">
          {showEmptyNote && emptyNote ? (
            <p className={rowLabel}>
              {emptyNote}
            </p>
          ) : null}
          {rows.map((row) => (
            <div key={row.label} className="flex w-full items-start justify-between gap-2">
              <span className={rowLabel}>
                {row.label}
              </span>
              <Tooltip label={row.value}>
                <span className={rowValue}>
                  {row.value}
                </span>
              </Tooltip>
            </div>
          ))}
          {outputPills.length > 0 ? (
            <div className="flex w-full flex-col gap-1 pt-0.5">
              <p className={microLabel}>
                {t("workflow.outputs", "Outputs")}
              </p>
              <div className="flex flex-wrap gap-1">
                {outputPills.map((pill) => (
                  <span
                    key={pill}
                    className="rounded-[6px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] px-1.5 py-0.5 font-mono text-caption font-medium leading-[14px] text-[var(--text-secondary)]"
                  >
                    {pill}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          {runStep && runMeta ? (
            <div className="flex w-full flex-col gap-1 border-t border-solid border-[var(--color-border-subtle)] pt-1.5">
              {/* What happened, before what came out of it: state, then the
                  cost of reaching it. Unrecorded facts are simply absent. */}
              <div className="flex w-full flex-wrap items-baseline gap-x-1.5">
                <span
                  className={rowLabel}
                  style={{ color: runMeta.statusColor }}
                >
                  {runMeta.statusLabel}
                </span>
                {runMeta.facts.length > 0 ? (
                  <span className={rowLabel}>
                    {runMeta.facts.join(" · ")}
                  </span>
                ) : null}
              </div>
              {showPayloads ? (
                <>
                  {runInputText.length > 0 ? (
                    <div className="flex w-full flex-col gap-0.5">
                      <span className={rowLabel}>
                        {resolvedInputLabel}
                      </span>
                      <p className={ioText}>
                        {runInputText}
                      </p>
                    </div>
                  ) : null}
                  {/* A failed execution has no output worth a block - the reason
                      it failed takes that slot. */}
                  {runErrorBlock ??
                    (runOutputText.length > 0 ? (
                      <div className="flex w-full flex-col gap-0.5">
                        <span className={rowLabel}>
                          {t("workflow.output", "Output")}
                        </span>
                        <p className={ioText}>
                          {runOutputText}
                        </p>
                      </div>
                    ) : null)}
                </>
              ) : (
                <>
                  {/* The failure reason is not a payload: the BFF nulls the I/O
                      for this viewer but keeps `error`, and the run inspector
                      shows it under the same redaction. */}
                  {runErrorBlock}
                  <p className={rowLabel}>
                    {t("workflow.payloadsHidden", "Payloads hidden")}
                  </p>
                </>
              )}
              {showExecutions ? (
                <div className="flex w-full flex-col gap-1 pt-0.5">
                  <p className={microLabel}>
                    {t("workflow.executions", "Executions")}
                  </p>
                  {/* The cap drops the OLDEST iterations, so the note belongs
                      above the rows it stands in for. */}
                  {executionRows.hiddenCount > 0 ? (
                    <p className={rowLabel}>
                      {t("workflow.moreInInspector", "+{{count}} more in inspector", { count: executionRows.hiddenCount })}
                    </p>
                  ) : null}
                  {executionRows.rows.map((row) => (
                    <div key={row.key} className="flex w-full items-center justify-between gap-2">
                      <span
                        className={cn(rowLabel, "font-mono tabular-nums")}
                      >
                        {row.label}
                      </span>
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={rowLabel}
                          style={{ color: row.statusColor }}
                        >
                          {row.statusLabel}
                        </span>
                        {row.duration != null ? (
                          <span
                            className={cn(rowLabel, "tabular-nums")}
                          >
                            {row.duration}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Figma `4240:223847` (running) / `4055:111652` (completed) — agent node chrome on the canvas during a test run. */
type WorkflowAgentCanvasTestRunState =
  | { phase: "running"; startedAt: number }
  | { phase: "completed" };

/** Checkpoint pause during the simulated bottom-bar Run. */
type WorkflowHumanCanvasTestRunState =
  | { phase: "waiting" }
  | { phase: "completed" }
  | { phase: "rejected" };

/** Overlays that portal into the canvas while it is fullscreen (see useOverlayContainer). */
const OVERLAY_IN_CANVAS =
  "[data-radix-popper-content-wrapper],[role=dialog],[role=alertdialog],[data-echo-modal-overlay],[data-echo-toaster]";

const CANVAS_DOT_GRID_PX = 16;
const ZOOM_MIN = 0.12;
const ZOOM_MAX = 2.5;

function workflowDefinitionPrimaryLabel(d: TriggerDefinition): string {
  const raw = d.title?.trim();
  if (raw) return raw;
  if (d.triggerAddKind === "schedule") return tr("workflow.schedule", "Schedule");
  if (d.triggerAddKind === "api") return tr("workflow.triggerLabel", "Trigger");
  if (d.triggerAddKind === "webhook") return tr("workflow.webhook", "Webhook");
  if (d.triggerAddKind === "file_upload") return tr("workflow.fileUpload", "File upload");
  if (d.triggerAddKind === "event") return tr("workflow.event", "Event");
  if (d.triggerAddKind === "manual") return tr("workflow.manual", "Manual");
  return tr("workflow.configureTrigger", "Configure Trigger");
}

/** Primary line for a trigger canvas node (may summarize multiple definitions). */
export function workflowTriggerNodePrimaryLabel(n: CanvasTrigger): string {
  const raw = n.title?.trim();
  if (raw) return raw;
  const defs = n.definitions ?? [];
  const withKind = defs.filter((x) => x.triggerAddKind);
  if (defs.length === 0 || withKind.length === 0) return tr("workflow.configureTrigger", "Configure Trigger");
  if (withKind.length === 1) return workflowDefinitionPrimaryLabel(withKind[0]);
  return tr("workflow.triggerCount", "Trigger ({{count}})", { count: withKind.length });
}

export function workflowTriggerPrimaryLabel(n: CanvasTrigger): string {
  return workflowTriggerNodePrimaryLabel(n);
}

function workflowTriggerNodeSecondaryHint(n: CanvasTrigger): string {
  const defs = n.definitions ?? [];
  const withKind = defs.filter((d) => d.triggerAddKind);
  if (withKind.length === 0) return tr("workflow.noTriggerConfigured", "No trigger configured");

  const lines: string[] = [];
  for (const d of withKind) {
    if (d.triggerAddKind === "schedule") {
      lines.push(
        workflowHasScheduleConfig(d) ? workflowFormatScheduleSummary(d) : tr("workflow.scheduleNotConfigured", "Schedule - not configured"),
      );
    } else if (d.triggerAddKind === "api") {
      lines.push(tr("workflow.triggerLabel", "Trigger"));
    } else if (d.triggerAddKind === "webhook") {
      lines.push(d.subtitle?.trim() || tr("workflow.webhook", "Webhook"));
    } else if (d.triggerAddKind === "file_upload") {
      lines.push(d.subtitle?.trim() || tr("workflow.uploadFileToStart", "Upload a file to start"));
    } else if (d.triggerAddKind === "manual") {
      lines.push(d.subtitle?.trim() || tr("workflow.startItFromRunMode", "Start it from Run mode"));
    } else if (d.triggerAddKind === "event") {
      const provider = d.eventProvider?.trim() || "github";
      const event = d.eventName?.trim() || "issue_opened";
      lines.push(`${provider}.${event}`);
    }
  }
  if (lines.length > 0) return lines.slice(0, 2).join(" · ") + (lines.length > 2 ? "…" : "");
  const raw = n.subtitle?.trim();
  if (raw) return raw;
  return tr("workflow.noTriggerConfigured", "No trigger configured");
}

export function workflowTriggerSecondaryLabel(n: CanvasTrigger): string {
  return workflowTriggerNodeSecondaryHint(n);
}

export function workflowWeekdayChips(): { day: number; label: string }[] {
  return [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, label: weekdayShort(day) }));
}

export function workflowHasScheduleConfig(d: TriggerDefinition): boolean {
  return (
    (d.scheduleTimeLocal?.trim() ?? "").length > 0 ||
    (d.scheduleWeekdays?.length ?? 0) > 0 ||
    d.scheduleDayOfMonth != null ||
    (d.scheduleTimezone?.trim() ?? "").length > 0 ||
    d.scheduleRepeat != null
  );
}

export function workflowFormatScheduleSummary(d: TriggerDefinition): string {
  const time = (d.scheduleTimeLocal?.trim() ?? "") || "-";
  const tzRaw = d.scheduleTimezone?.trim();
  const tzLabel = tzRaw ? (tzRaw.includes("/") ? tzRaw.split("/").pop()?.replace(/_/g, " ") ?? tzRaw : tzRaw) : "-";
  const repeat = d.scheduleRepeat ?? "weekly";
  if (repeat === "monthly") {
    const dom = d.scheduleDayOfMonth;
    return tr("workflow.scheduleMonthlySummary", "{{time}} · day {{day}} of month · {{tz}}", { time, day: dom != null ? String(dom) : "-", tz: tzLabel });
  }
  const wd = (d.scheduleWeekdays ?? []).slice().sort((a, b) => a - b);
  const days = wd.length > 0 ? wd.map((day) => weekdayShort(day)).join(", ") : tr("workflow.pickDays", "pick days");
  return tr("workflow.scheduleWeeklySummary", "{{time}} · {{days}} · {{tz}}", { time, days, tz: tzLabel });
}

/** True when every schedule field needed to run is filled (collapse affordance). */
export function workflowScheduleFullyConfigured(d: TriggerDefinition): boolean {
  if ((d.scheduleTimeLocal?.trim() ?? "").length === 0) return false;
  if ((d.scheduleTimezone?.trim() ?? "").length === 0) return false;
  const repeat = d.scheduleRepeat ?? "weekly";
  if (repeat === "monthly") {
    const dom = d.scheduleDayOfMonth;
    return dom != null && dom >= 1 && dom <= 31;
  }
  return (d.scheduleWeekdays?.length ?? 0) > 0;
}

export function workflowToggleWeekday(list: number[] | undefined, day: number): number[] {
  const cur = list ?? [];
  if (cur.includes(day)) return cur.filter((d) => d !== day).sort((a, b) => a - b);
  return [...cur, day].sort((a, b) => a - b);
}

/** Node width in world px — ports sit on left/right/top/bottom (centered node transform). */
const WORKFLOW_NODE_W = 220;
/**
 * Nominal visual node height for top/bottom port math (idle trigger/agent/human nodes).
 * Collision / ports prefer measured shell size when available; this is the fallback.
 */
const WORKFLOW_NODE_H = 100;
/** Port circles sit half outside the shell — include in collision AABB. */
const WORKFLOW_NODE_PORT_OUTSET = 8;
/** Gap between node AABBs during placement / drag nudge (world px). */
const WORKFLOW_NODE_COLLISION_GAP = 8;
const WORKFLOW_NODE_DEFAULT_SIZE = { w: WORKFLOW_NODE_W, h: WORKFLOW_NODE_H } as const;
/** Offset (world px) for a paste when the cursor position is unknown. */
const WORKFLOW_NODE_PASTE_OFFSET = 40;

type WorkflowNodeCollisionSize = { w: number; h: number };
type WorkflowNodeSizeLookup = (kind: CanvasNodeKind, id: string) => WorkflowNodeCollisionSize;

function workflowPortHalfExtents(size: WorkflowNodeCollisionSize): { dx: number; dy: number } {
  return { dx: size.w / 2, dy: size.h / 2 };
}

const WORKFLOW_EDGE_ARROW_TARGET_INSET = 0;
const WORKFLOW_EDGE_DRAFT_END_INSET = 4;
/** Below this pointer travel (screen px) a port press is a click — the wire stays armed for click-then-click. */
const WIRE_DRAG_TAP_SLOP_PX = 6;

const OUTPUT_PORT_SIDES: PortSide[] = ["right", "bottom"];
const INPUT_PORT_SIDES: PortSide[] = ["left", "top"];

function workflowPortOutward(side: PortSide): { x: number; y: number } {
  if (side === "right") return { x: 1, y: 0 };
  if (side === "left") return { x: -1, y: 0 };
  if (side === "bottom") return { x: 0, y: 1 };
  return { x: 0, y: -1 };
}

function workflowPullEndTowardFrom(
  from: { x: number; y: number },
  to: { x: number; y: number },
  pullPx: number,
): { x: number; y: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return to;
  const ux = dx / len;
  const uy = dy / len;
  const allow = Math.min(pullPx, Math.max(0, len - 6));
  if (allow <= 0) return to;
  return { x: to.x - ux * allow, y: to.y - uy * allow };
}

export { workflowNodeKey };

export function workflowAgentNodeTitle(a: Pick<CanvasAgent, "assigned" | "libraryName">): string {
  const linked = a.assigned === true && a.libraryName != null && a.libraryName.length > 0;
  return linked ? a.libraryName! : tr("workflow.assignAnAgent", "Assign an Agent");
}

function workflowAgentNodeHeaderIcon(libraryName: string | undefined, linked: boolean) {
  if (!linked) return Plus;
  if (libraryName === "Reconciliation") return LineChart;
  if (libraryName === "Late Payment Contact") return Clock4;
  return Bot;
}

/** Stroke color for linked library agents on canvas nodes and inspector rows (Figma domain icons). */
export function workflowAgentLibraryIconClass(libraryName: string | undefined, linked: boolean): string {
  if (!linked) return "text-[var(--text-secondary)]";
  if (libraryName === "Reconciliation") return "text-[var(--accent-blue)]";
  if (libraryName === "Late Payment Contact") return "text-[var(--accent-red)]";
  return "text-[var(--text-secondary)]";
}

function workflowGetNodeCenter(
  kind: CanvasNodeKind,
  id: string,
  triggers: CanvasTrigger[],
  agents: CanvasAgent[],
  humans: CanvasHuman[],
  fileUploads: CanvasFileUpload[] = [],
): { x: number; y: number } | null {
  if (kind === "trigger") {
    const t = triggers.find((n) => n.id === id);
    return t ? { x: t.x, y: t.y } : null;
  }
  if (kind === "human") {
    const h = humans.find((n) => n.id === id);
    return h ? { x: h.x, y: h.y } : null;
  }
  if (kind === "file_upload") {
    const f = fileUploads.find((n) => n.id === id);
    return f ? { x: f.x, y: f.y } : null;
  }
  const a = agents.find((n) => n.id === id);
  return a ? { x: a.x, y: a.y } : null;
}

function workflowGetPortWorld(
  kind: CanvasNodeKind,
  id: string,
  side: PortSide,
  triggers: CanvasTrigger[],
  agents: CanvasAgent[],
  humans: CanvasHuman[],
  fileUploads: CanvasFileUpload[] = [],
  sizeOf?: WorkflowNodeSizeLookup,
): { x: number; y: number } | null {
  const c = workflowGetNodeCenter(kind, id, triggers, agents, humans, fileUploads);
  if (!c) return null;
  const { dx, dy } = workflowPortHalfExtents(sizeOf?.(kind, id) ?? WORKFLOW_NODE_DEFAULT_SIZE);
  if (side === "right") return { x: c.x + dx, y: c.y };
  if (side === "left") return { x: c.x - dx, y: c.y };
  if (side === "bottom") return { x: c.x, y: c.y + dy };
  return { x: c.x, y: c.y - dy };
}

function workflowClamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function workflowConnectorControlPoints(
  from: { x: number; y: number },
  to: { x: number; y: number },
  fromSide: PortSide,
  toSide: PortSide,
): { x1: number; y1: number; x2: number; y2: number } {
  const span = Math.hypot(to.x - from.x, to.y - from.y);
  const T_cap = Math.max(span * 0.49, 26);
  const T = workflowClamp(workflowClamp(span * 0.42, 28, Math.min(190, T_cap)), 24, T_cap);
  const o1 = workflowPortOutward(fromSide);
  const o2 = workflowPortOutward(toSide);
  return {
    x1: from.x + o1.x * T,
    y1: from.y + o1.y * T,
    x2: to.x + o2.x * T,
    y2: to.y + o2.y * T,
  };
}

function workflowConnectorPath(
  from: { x: number; y: number },
  to: { x: number; y: number },
  fromSide: PortSide,
  toSide: PortSide,
): string {
  const { x1, y1, x2, y2 } = workflowConnectorControlPoints(from, to, fromSide, toSide);
  return `M ${from.x} ${from.y} C ${x1} ${y1} ${x2} ${y2} ${to.x} ${to.y}`;
}

function workflowConnectorMidpoint(
  from: { x: number; y: number },
  to: { x: number; y: number },
  fromSide: PortSide,
  toSide: PortSide,
): { x: number; y: number } {
  const { x1, y1, x2, y2 } = workflowConnectorControlPoints(from, to, fromSide, toSide);
  return {
    x: 0.125 * from.x + 0.375 * x1 + 0.375 * x2 + 0.125 * to.x,
    y: 0.125 * from.y + 0.375 * y1 + 0.375 * y2 + 0.125 * to.y,
  };
}

/** Pick output→input ports that minimize port-to-port distance (right/bottom → left/top). */
function workflowBestPortSides(
  fromCenter: { x: number; y: number },
  toCenter: { x: number; y: number },
  fromSize: WorkflowNodeCollisionSize = WORKFLOW_NODE_DEFAULT_SIZE,
  toSize: WorkflowNodeCollisionSize = WORKFLOW_NODE_DEFAULT_SIZE,
): { fromSide: PortSide; toSide: PortSide } {
  const fromE = workflowPortHalfExtents(fromSize);
  const toE = workflowPortHalfExtents(toSize);
  let best: { fromSide: PortSide; toSide: PortSide; score: number } = {
    fromSide: "right",
    toSide: "left",
    score: Number.POSITIVE_INFINITY,
  };
  for (const fromSide of OUTPUT_PORT_SIDES) {
    for (const toSide of INPUT_PORT_SIDES) {
      const a = {
        x: fromCenter.x + (fromSide === "right" ? fromE.dx : fromSide === "left" ? -fromE.dx : 0),
        y: fromCenter.y + (fromSide === "bottom" ? fromE.dy : fromSide === "top" ? -fromE.dy : 0),
      };
      const b = {
        x: toCenter.x + (toSide === "right" ? toE.dx : toSide === "left" ? -toE.dx : 0),
        y: toCenter.y + (toSide === "bottom" ? toE.dy : toSide === "top" ? -toE.dy : 0),
      };
      const score = Math.hypot(b.x - a.x, b.y - a.y);
      if (score < best.score) best = { fromSide, toSide, score };
    }
  }
  return { fromSide: best.fromSide, toSide: best.toSide };
}

function workflowEdgeRoutedGeometry(
  fromKind: CanvasNodeKind,
  fromId: string,
  toKind: CanvasNodeKind,
  toId: string,
  triggers: CanvasTrigger[],
  agents: CanvasAgent[],
  humans: CanvasHuman[],
  fileUploads: CanvasFileUpload[] = [],
  locked?: { fromSide?: PortSide; toSide?: PortSide },
  sizeOf?: WorkflowNodeSizeLookup,
): { d: string; mid: { x: number; y: number } } | null {
  const fromC = workflowGetNodeCenter(fromKind, fromId, triggers, agents, humans, fileUploads);
  const toC = workflowGetNodeCenter(toKind, toId, triggers, agents, humans, fileUploads);
  if (!fromC || !toC) return null;
  const fromSize = sizeOf?.(fromKind, fromId) ?? WORKFLOW_NODE_DEFAULT_SIZE;
  const toSize = sizeOf?.(toKind, toId) ?? WORKFLOW_NODE_DEFAULT_SIZE;
  const picked = workflowBestPortSides(fromC, toC, fromSize, toSize);
  const fromSide = locked?.fromSide ?? picked.fromSide;
  const toSide = locked?.toSide ?? picked.toSide;
  const from = workflowGetPortWorld(fromKind, fromId, fromSide, triggers, agents, humans, fileUploads, sizeOf);
  const to = workflowGetPortWorld(toKind, toId, toSide, triggers, agents, humans, fileUploads, sizeOf);
  if (!from || !to) return null;
  const toVis = workflowPullEndTowardFrom(from, to, WORKFLOW_EDGE_ARROW_TARGET_INSET);
  return {
    d: workflowConnectorPath(from, toVis, fromSide, toSide),
    mid: workflowConnectorMidpoint(from, toVis, fromSide, toSide),
  };
}

function workflowDraftRoutedPath(
  fromKind: CanvasNodeKind,
  fromId: string,
  fromSide: PortSide,
  cursorX: number,
  cursorY: number,
  triggers: CanvasTrigger[],
  agents: CanvasAgent[],
  humans: CanvasHuman[],
  fileUploads: CanvasFileUpload[] = [],
  sizeOf?: WorkflowNodeSizeLookup,
): string | null {
  const from = workflowGetPortWorld(fromKind, fromId, fromSide, triggers, agents, humans, fileUploads, sizeOf);
  if (!from) return null;
  const end = workflowPullEndTowardFrom(from, { x: cursorX, y: cursorY }, WORKFLOW_EDGE_DRAFT_END_INSET);
  // Aim the free end opposite the start side when possible.
  const toSide: PortSide =
    fromSide === "right" ? "left" : fromSide === "left" ? "right" : fromSide === "bottom" ? "top" : "bottom";
  return workflowConnectorPath(from, end, fromSide, toSide);
}

/** Draft while picking a parent: curve from cursor to this node’s chosen input. */
function workflowDraftUpstreamRoutedPath(
  toKind: CanvasNodeKind,
  toId: string,
  toSide: PortSide,
  cursorX: number,
  cursorY: number,
  triggers: CanvasTrigger[],
  agents: CanvasAgent[],
  humans: CanvasHuman[],
  fileUploads: CanvasFileUpload[] = [],
  sizeOf?: WorkflowNodeSizeLookup,
): string | null {
  const to = workflowGetPortWorld(toKind, toId, toSide, triggers, agents, humans, fileUploads, sizeOf);
  if (!to) return null;
  const toVis = workflowPullEndTowardFrom({ x: cursorX, y: cursorY }, to, WORKFLOW_EDGE_DRAFT_END_INSET);
  const fromSide: PortSide =
    toSide === "left" ? "right" : toSide === "right" ? "left" : toSide === "top" ? "bottom" : "top";
  return workflowConnectorPath({ x: cursorX, y: cursorY }, toVis, fromSide, toSide);
}

/** Snapped draft wire: the in-progress curve locked onto the prospective drop target's port. */
function workflowDraftSnappedPath(
  wire: WireFrom,
  target: WireDropTarget,
  triggers: CanvasTrigger[],
  agents: CanvasAgent[],
  humans: CanvasHuman[],
  fileUploads: CanvasFileUpload[] = [],
  sizeOf?: WorkflowNodeSizeLookup,
): string | null {
  const targetPort = workflowGetPortWorld(target.kind, target.id, target.side, triggers, agents, humans, fileUploads, sizeOf);
  if (!targetPort) return null;
  if (wire.mode === "downstream") {
    const from = workflowGetPortWorld(wire.fromKind, wire.fromId, wire.fromSide, triggers, agents, humans, fileUploads, sizeOf);
    if (!from) return null;
    const end = workflowPullEndTowardFrom(from, targetPort, WORKFLOW_EDGE_DRAFT_END_INSET);
    return workflowConnectorPath(from, end, wire.fromSide, target.side);
  }
  const to = workflowGetPortWorld(wire.toKind, wire.toId, wire.toSide, triggers, agents, humans, fileUploads, sizeOf);
  if (!to) return null;
  const toVis = workflowPullEndTowardFrom(targetPort, to, WORKFLOW_EDGE_DRAFT_END_INSET);
  return workflowConnectorPath(targetPort, toVis, target.side, wire.toSide);
}

/** Wraps a workflow node with left/right/top/bottom connection ports. */
function WorkflowCanvasNodeShell({
  children,
  nodeKey,
  onCollisionSize,
  isDragging,
  unreachable,
  onNodePointerDown,
  onNodePointerMove,
  onNodePointerUp,
  onNodePointerCancel,
  onNodeLostPointerCapture,
  onSelect,
  style,
  outputActive,
  inputActive,
  portsVisible,
  snapPortSide,
  onOutputPortPointerDown,
  onInputPortPointerDown,
}: {
  children: React.ReactNode;
  /** Stable id for measured collision size (`trigger:…` / `agent:…` / `human:…`). */
  nodeKey: string;
  onCollisionSize?: (key: string, size: WorkflowNodeCollisionSize | null) => void;
  isDragging?: boolean;
  unreachable?: boolean;
  // Edit affordances — all optional. Omitted in read-only: no drag, no ports.
  onNodePointerDown?: React.PointerEventHandler<HTMLDivElement>;
  onNodePointerMove?: React.PointerEventHandler<HTMLDivElement>;
  onNodePointerUp?: React.PointerEventHandler<HTMLDivElement>;
  onNodePointerCancel?: React.PointerEventHandler<HTMLDivElement>;
  onNodeLostPointerCapture?: React.PointerEventHandler<HTMLDivElement>;
  /** Read-only selection (editor selects via drag tap-detection instead). */
  onSelect?: () => void;
  style: React.CSSProperties;
  outputActive?: boolean;
  inputActive?: boolean;
  /** Ports render only while a node is selected (or a wire is in progress). */
  portsVisible?: boolean;
  /** Port an in-progress wire would land on if released here — highlighted as the drop target. */
  snapPortSide?: PortSide | null;
  onOutputPortPointerDown?: (side: PortSide, e: React.PointerEvent<HTMLButtonElement>) => void;
  onInputPortPointerDown?: (side: PortSide, e: React.PointerEvent<HTMLButtonElement>) => void;
}) {
  const { t } = useTranslation("common");
  const boxRef = useRef<HTMLDivElement>(null);
  const draggable = onNodePointerDown != null;
  const showPorts =
    onInputPortPointerDown != null && onOutputPortPointerDown != null && portsVisible === true;
  const portClass = (active: boolean) =>
    cn(
      "absolute z-20 flex size-4 cursor-crosshair items-center justify-center rounded-full border border-solid border-[var(--border-default)] bg-[var(--bg-tertiary)] shadow-sm pointer-events-auto hover:border-[var(--accent-orange)] hover:ring-2 hover:ring-[var(--accent-orange)]/30",
      active && "border-[var(--accent-orange)] ring-2 ring-[var(--accent-orange)]/40",
    );

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el || !onCollisionSize) return;
    const report = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w <= 0 || h <= 0) return;
      onCollisionSize(nodeKey, { w, h });
    };
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => {
      ro.disconnect();
      onCollisionSize(nodeKey, null);
    };
  }, [nodeKey, onCollisionSize]);

  const cursorClass =
    snapPortSide != null
      ? "cursor-crosshair"
      : draggable
        ? isDragging
          ? "cursor-grabbing"
          : "cursor-grab"
        : onSelect
          ? "cursor-pointer"
          : "";

  return (
    <div
      className={`pointer-events-auto absolute touch-none ${cursorClass}`}
      style={style}
      data-node-key={nodeKey}
      onPointerDown={onNodePointerDown}
      onPointerMove={onNodePointerMove}
      onPointerUp={onNodePointerUp}
      onPointerCancel={onNodePointerCancel}
      onLostPointerCapture={onNodeLostPointerCapture}
      onClick={draggable ? undefined : onSelect}
      // Read-only canvases (published run view) select nodes by click; give
      // keyboard users the same path.
      role={!draggable && onSelect ? "button" : undefined}
      tabIndex={!draggable && onSelect ? 0 : undefined}
      onKeyDown={
        !draggable && onSelect
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect();
              }
            }
          : undefined
      }
    >
      <div
        ref={boxRef}
        className="relative"
        style={{ width: WORKFLOW_NODE_W }}
      >
        {unreachable ? (
          <Tooltip label={t("workflow.nodeNotConnected", "This node is not connected to any trigger")}>
            <span
              role="img"
              aria-label={t("workflow.nodeNotConnected", "This node is not connected to any trigger")}
              className="absolute -right-1.5 -top-1.5 z-30 flex size-5 cursor-help items-center justify-center rounded-full border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)] text-[var(--accent-orange)] shadow-sm"
            >
              <TriangleAlert className="size-3" strokeWidth={2} aria-hidden />
            </span>
          </Tooltip>
        ) : null}
        {children}
        {showPorts ? (
          <>
            <Tooltip label={t("workflow.inputPortConnect", "Input - connect in, or drag to parent’s output")}>
              <button
                type="button"
                data-workflow-port="in"
                aria-label={t("workflow.inputPortLeft", "Input (left) - connect in, or drag to a parent’s output")}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onInputPortPointerDown("left", e);
                }}
                className={`${portClass(Boolean(inputActive) || snapPortSide === "left")} left-0 top-1/2 -translate-x-1/2 -translate-y-1/2`}
              />
            </Tooltip>
            <Tooltip label={t("workflow.inputTop", "Input (top)")}>
              <button
                type="button"
                data-workflow-port="in"
                aria-label={t("workflow.inputPortTop", "Input (top) - connect in, or drag to a parent’s output")}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onInputPortPointerDown("top", e);
                }}
                className={`${portClass(Boolean(inputActive) || snapPortSide === "top")} left-1/2 top-0 -translate-x-1/2 -translate-y-1/2`}
              />
            </Tooltip>
            <Tooltip label={t("workflow.outputPortConnect", "Output - connect downstream")}>
              <button
                type="button"
                data-workflow-port="out"
                aria-label={t("workflow.outputPortRight", "Output (right) - connect downstream, or parent when linking from child input")}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onOutputPortPointerDown("right", e);
                }}
                className={`${portClass(Boolean(outputActive) || snapPortSide === "right")} right-0 top-1/2 translate-x-1/2 -translate-y-1/2`}
              />
            </Tooltip>
            <Tooltip label={t("workflow.outputBottom", "Output (bottom)")}>
              <button
                type="button"
                data-workflow-port="out"
                aria-label={t("workflow.outputPortBottom", "Output (bottom) - connect downstream, or parent when linking from child input")}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onOutputPortPointerDown("bottom", e);
                }}
                className={`${portClass(Boolean(outputActive) || snapPortSide === "bottom")} bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2`}
              />
            </Tooltip>
          </>
        ) : null}
      </div>
    </div>
  );
}

function CanvasIconButton({
  label,
  children,
  disabled,
  onClick,
}: {
  label: string;
  children: React.ReactNode;
  /** When true, button is inactive (e.g. not yet implemented). */
  disabled?: boolean;
  onClick?: () => void;
}) {
  const isDisabled = disabled === true || !onClick;
  return (
    <Tooltip label={label}>
      <button
        type="button"
        disabled={isDisabled}
        onClick={onClick}
        aria-label={label}
        className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[6px] border border-solid border-border-subtle bg-[var(--bg-secondary)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {children}
      </button>
    </Tooltip>
  );
}

function BottomBarIconButton({
  label,
  description,
  children,
  disabled,
  onClick,
}: {
  label: string;
  /** Full sentence shown on hover. When omitted, a short default is used. */
  description?: string;
  children: React.ReactNode;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const trimmed = description?.trim() ?? "";
  const { t } = useTranslation("common");
  const hint = (() => {
    if (trimmed.length > 0) {
      return disabled ? `${trimmed} ${t("workflow.notAvailableYet", "Not available yet.")}` : trimmed;
    }
    if (disabled) return t("workflow.comingSoon", "Coming soon");
    return label;
  })();

  return (
    <Tooltip label={hint}>
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-label={label}
        className="flex size-[20px] shrink-0 items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {children}
      </button>
    </Tooltip>
  );
}

export const WORKFLOW_INVERSE_BG = "var(--text-primary)";

/** Lucide `Zap` closed path — solid orange in trigger **inspector** only; toolbar uses outline stroke. */
export const WORKFLOW_ZAP_SOLID = {
  fill: "var(--accent-orange)",
  stroke: "none" as const,
  strokeWidth: 0,
};

/** Icon-chip chrome matching agent-setting `AgentIconBadge` (1.4px tertiary border, warm bg). */
export const WORKFLOW_AGENT_ICON_BADGE_CLASS =
  "flex shrink-0 items-center justify-center border-[1.4px] border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]";

/** Primary name line: linked agent title (`<p>`) and trigger title (`<input>`) — keep metrics in sync. */
export const WORKFLOW_SIDEBAR_HEADING_TITLE_CLASS =
  "text-h7 leading-6";

/** Secondary line: agent description, agent detail body, trigger subtitle — same font metrics as title companion. */
export const WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS =
  "text-small font-medium leading-[1.25]";

/** All triggers, agents, and human-approval nodes in the canvas test-run set:
 *  upstream closure of the seed agents, plus humans reachable downstream from that set
 *  (so a terminal Human after the last agent still pauses the simulated Run). */
export function workflowCollectCanvasTestRunNodes(
  edges: WorkflowEdge[],
  seedAgentIds: string[],
): {
  agentIds: string[];
  triggerIds: string[];
  humanIds: string[];
} {
  const agents = new Set<string>();
  const triggers = new Set<string>();
  const humans = new Set<string>();
  const visited = new Set<string>();
  const stack: { kind: CanvasNodeKind; id: string }[] = seedAgentIds.map((id) => ({
    kind: "agent" as const,
    id,
  }));

  while (stack.length > 0) {
    const n = stack.pop()!;
    const key = workflowNodeKey(n.kind, n.id);
    if (visited.has(key)) continue;
    visited.add(key);
    if (n.kind === "agent") agents.add(n.id);
    else if (n.kind === "trigger") triggers.add(n.id);
    else if (n.kind === "human") humans.add(n.id);
    for (const e of edges) {
      if (e.toKind !== n.kind || e.toId !== n.id) continue;
      stack.push({ kind: e.fromKind, id: e.fromId });
    }
  }

  let grew = true;
  while (grew) {
    grew = false;
    for (const e of edges) {
      if (e.toKind !== "human" || humans.has(e.toId)) continue;
      const fromIn =
        (e.fromKind === "agent" && agents.has(e.fromId)) ||
        (e.fromKind === "trigger" && triggers.has(e.fromId)) ||
        (e.fromKind === "human" && humans.has(e.fromId));
      if (!fromIn) continue;
      humans.add(e.toId);
      grew = true;
    }
  }

  return { agentIds: [...agents], triggerIds: [...triggers], humanIds: [...humans] };
}

/** Icon + color for an agent by library label — real agent-setting icon/color when the
 *  picker option carries them, else the Figma preset icon with its stroke class. */
export function workflowAgentVisualByLabel(
  options: WorkflowLibraryAgentOption[],
  label: string | undefined,
  linked: boolean,
): { Icon: LucideIcon; className: string; color?: string; providerIconSlug?: string } {
  const opt = linked && label ? options.find((o) => o.label === label) : undefined;
  return {
    Icon: opt?.Icon ?? workflowAgentNodeHeaderIcon(label, linked),
    className: workflowAgentLibraryIconClass(label, linked),
    color: opt?.iconColor,
    providerIconSlug: opt?.providerIconSlug,
  };
}

export function workflowLibraryAgentOptionByLabel(
  options: WorkflowLibraryAgentOption[],
  label: string,
): WorkflowLibraryAgentOption {
  const found = options.find((o) => o.label === label);
  if (found) return found;
  return {
    label,
    description: tr("workflow.libraryAgentLinked", "Library agent linked to this node."),
    detail: tr("workflow.agentRunsPlaybook", "This agent runs the \"{{label}}\" playbook from your library.", { label }),
    Icon: Bot,
  };
}

/** A plain-button menu row: Radix highlights by `data-highlighted`, a native list by hover and focus. */
export const WORKFLOW_MENU_BUTTON_ROW_CLASS = cn(
  MENU_ROW_CLASS,
  "w-full text-left text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] focus-visible:bg-[var(--bg-tertiary)]",
);

/**
 * Shared listbox body for the inspector agent pickers — options grouped into
 * "My Agents" and "Connected Agents" (v2 §5); templates select like any agent.
 * Drawn as menu rows (the host gives the panel its menu surface): a muted group
 * label, a two-line row per agent, an inset separator between groups.
 */
export function WorkflowAgentPickerOptions({
  libraryOptions,
  integrationOptions,
  selectedLabel,
  onPick,
}: {
  libraryOptions: WorkflowLibraryAgentOption[];
  integrationOptions: WorkflowLibraryAgentOption[];
  selectedLabel?: string;
  onPick: (option: WorkflowLibraryAgentOption) => void;
}) {
  const { t } = useTranslation("common");
  const groups = [
    { title: t("workflow.myAgents", "My Agents"), options: libraryOptions },
    { title: t("workflow.toolAgentTemplates", "Connected Agents"), options: integrationOptions },
  ].filter((g) => g.options.length > 0);
  return (
    <>
      {groups.map((group, index) => (
        <div key={group.title}>
          {index > 0 ? <div aria-hidden className={MENU_SEPARATOR_CLASS} /> : null}
          <p className="truncate px-2.5 pb-[3px] pt-[5px] text-small text-[var(--text-muted)]">{group.title}</p>
          {group.options.map((opt) => {
            const selected = selectedLabel != null ? opt.label === selectedLabel : undefined;
            return (
              <button
                key={opt.id ?? opt.label}
                type="button"
                role="option"
                aria-selected={selected}
                className={cn(WORKFLOW_MENU_BUTTON_ROW_CLASS, "items-start gap-2.5 py-2")}
                onClick={() => onPick(opt)}
              >
                <div className={`size-8 rounded-[10px] ${WORKFLOW_AGENT_ICON_BADGE_CLASS}`}>
                  {opt.providerIconSlug ? (
                    <ProviderIcon slug={opt.providerIconSlug} size={16} className="shrink-0" />
                  ) : (
                    <opt.Icon
                      className="size-4 text-[var(--text-secondary)]"
                      style={opt.iconColor ? { color: opt.iconColor } : undefined}
                      strokeWidth={2}
                      aria-hidden
                    />
                  )}
                </div>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-body font-medium text-[var(--text-primary)]">{opt.label}</span>
                  <span className="line-clamp-2 text-small text-[var(--text-muted)]">{opt.description}</span>
                </span>
                {selected ? (
                  <Check aria-hidden className={cn(MENU_TRAILING_ICON_CLASS, "mt-0.5 text-[var(--text-primary)]")} />
                ) : null}
              </button>
            );
          })}
        </div>
      ))}
    </>
  );
}

/** Multiline field for node-level agent overrides (Input / Output format). */
export const WORKFLOW_INSPECTOR_TEXTAREA_CLASS =
  "min-h-[72px] w-full resize-y rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)] px-[9px] py-2 text-body font-medium text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

function workflowTriggerListRowSubtitle(n: CanvasTrigger): string {
  const defs = n.definitions ?? [];
  const configured = defs.filter((d) => d.triggerAddKind);
  if (configured.length === 0) return tr("workflow.chooseTriggerType", "Choose Webhook, Schedule, or Manual");
  if (configured.length > 1) return tr("workflow.triggersOnNode", "{{count}} triggers on this node", { count: configured.length });
  const d = configured[0];
  if (d.triggerAddKind === "api") return tr("workflow.triggerLabel", "Trigger");
  if (d.triggerAddKind === "webhook") return tr("workflow.webhookEndpointHint", "Webhook - endpoint + generate secret in draft");
  if (d.triggerAddKind === "file_upload") return tr("workflow.fileUploadHint", "File upload - attach a file when you Run");
  if (d.triggerAddKind === "manual") return tr("workflow.manualHint", "Manual - start it yourself from Run mode");
  if (d.triggerAddKind === "event") {
    const provider = d.eventProvider?.trim() || "github";
    const event = d.eventName?.trim() || "issue_opened";
    return tr("workflow.eventSummary", "Event - {{provider}}.{{event}}", { provider, event });
  }
  if (workflowHasScheduleConfig(d)) return workflowFormatScheduleSummary(d);
  return tr("workflow.scheduleSetTimeAndDays", "Schedule - set time and days");
}

function workflowAgentEmbeddedTriggerSummary(definitions: TriggerDefinition[] | undefined): string {
  return workflowTriggerListRowSubtitle({ id: "agent-emb", x: 0, y: 0, definitions: definitions ?? [] });
}

/** Total tool count for a node (all tools on the tool agent). */
function toolAgentConnectableToolCount(
  toolAgent: ToolAgent,
  connectedProviders: ReadonlySet<string> | null,
): number {
  const actions =
    toolAgent.actions.length > 0
      ? toolAgent.actions
      : toolAgent.toolIds.map((id) => ({ id, connectionKey: null as string | null }));
  return actions.filter(
    (a) => a.connectionKey == null || connectedProviders == null || connectedProviders.has(a.connectionKey),
  ).length;
}

export function WorkflowOtherTriggerRow({
  trigger: trig,
  onSelect,
}: {
  trigger: CanvasTrigger;
  onSelect: () => void;
}) {
  const { t } = useTranslation("common");
  const d0 = trig.definitions?.find((x) => x.triggerAddKind) ?? trig.definitions?.[0];
  const Icon =
    d0?.triggerAddKind === "api"
      ? Globe
      : d0?.triggerAddKind === "webhook"
        ? Webhook
        : d0?.triggerAddKind === "file_upload"
          ? Upload
          : d0?.triggerAddKind === "event"
            ? Radio
            : d0?.triggerAddKind === "manual"
              ? Play
              : d0?.triggerAddKind === "schedule"
                ? AlarmClock
                : Clock4;
  const primary = workflowTriggerPrimaryLabel(trig);
  const detail = workflowTriggerListRowSubtitle(trig);
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full flex-col gap-1 rounded-[12px] border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)] p-2 text-left shadow-bevel-soft transition-colors hover:opacity-95 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
    >
      <div className="flex w-full min-w-0 items-center justify-between gap-1">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <div className="flex size-5 shrink-0 items-center justify-center rounded border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-px">
            <Icon className="size-3 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
          </div>
          <p
            className="min-w-0 flex-1 truncate text-body font-medium text-[var(--text-secondary)]"
          >
            {primary}
          </p>
        </div>
        <ChevronRight className="size-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
      </div>
      <div className="w-full shrink-0 rounded-[6px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-1.5 py-1">
        <p
          className="text-small font-medium leading-[1.25] text-[var(--text-muted)]"
        >
          {t("workflow.scheduleOrWebhook", "Schedule or Webhook:")}
        </p>
        <p
          className="truncate text-small font-medium leading-[1.25] text-[var(--text-disabled)]"
        >
          {detail}
        </p>
      </div>
    </button>
  );
}

export function workflowTimezoneSelectOptionsForDef(d: TriggerDefinition): TimeZoneOption[] {
  return timeZoneSelectOptions(d.scheduleTimezone);
}

/** Parses `HH:MM` (24h) from `scheduleTimeLocal`; empty strings if missing or invalid. */
function workflowParseScheduleTimeParts(v: string | undefined): { hour: string; minute: string } {
  const t = (v ?? "").trim();
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(t);
  if (!match) return { hour: "", minute: "" };
  const h = Math.min(23, Math.max(0, parseInt(match[1], 10)));
  const m = Math.min(59, Math.max(0, parseInt(match[2], 10)));
  return { hour: String(h).padStart(2, "0"), minute: String(m).padStart(2, "0") };
}

const WORKFLOW_SCHEDULE_HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const WORKFLOW_SCHEDULE_MINUTE_OPTIONS = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

const WORKFLOW_SCHEDULE_TIME_COMBO_INPUT_CLASS =
  "min-h-9 w-full rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)] px-3 py-2 pr-9 text-body font-medium text-[var(--text-primary)] shadow-well transition-colors hover:border-[var(--text-secondary)] focus:border-[var(--text-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

function workflowScheduleTimePartsForDisplay(v: string | undefined): { hour: string; minute: string } {
  const p = workflowParseScheduleTimeParts(v);
  if (p.hour !== "" && p.minute !== "") return p;
  return { hour: "09", minute: "00" };
}

function workflowNormalizeHourString(raw: string): string | undefined {
  const digits = raw.replace(/\D/g, "");
  if (digits === "") return undefined;
  const n = parseInt(digits, 10);
  if (Number.isNaN(n)) return undefined;
  return String(Math.min(23, Math.max(0, n))).padStart(2, "0");
}

function workflowNormalizeMinuteString(raw: string): string | undefined {
  const digits = raw.replace(/\D/g, "");
  if (digits === "") return undefined;
  const n = parseInt(digits, 10);
  if (Number.isNaN(n)) return undefined;
  return String(Math.min(59, Math.max(0, n))).padStart(2, "0");
}

function workflowNormalizeDayOfMonthDraft(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits === "") return "1";
  const n = parseInt(digits, 10);
  if (Number.isNaN(n)) return "1";
  return String(Math.min(31, Math.max(1, n)));
}

const WORKFLOW_SCHEDULE_DAY_OF_MONTH_OPTIONS = Array.from({ length: 31 }, (_, i) => String(i + 1));

function WorkflowScheduleTimePartField({
  id,
  srLabel,
  chooseAriaLabel,
  placeholder,
  value,
  onDraftChange,
  onBlurCommit,
  options,
  menuOpen,
  onMenuToggle,
  onCloseMenu,
  onPickOption,
  maxLength = 2,
}: {
  id: string;
  srLabel: string;
  chooseAriaLabel: string;
  placeholder: string;
  value: string;
  onDraftChange: (next: string) => void;
  onBlurCommit: () => void;
  options: readonly string[];
  menuOpen: boolean;
  onMenuToggle: () => void;
  onCloseMenu: () => void;
  onPickOption: (opt: string) => void;
  maxLength?: number;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => {
      const el = wrapRef.current;
      if (el && !el.contains(e.target as Node)) onCloseMenu();
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [menuOpen, onCloseMenu]);

  return (
    <div ref={wrapRef} className="relative min-w-0 flex-1">
      <label className="sr-only" htmlFor={id}>
        {srLabel}
      </label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        maxLength={maxLength}
        autoComplete="off"
        value={value}
        onChange={(e) => onDraftChange(e.target.value)}
        onBlur={onBlurCommit}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !isImeComposing(e)) {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
          }
        }}
        placeholder={placeholder}
        className={WORKFLOW_SCHEDULE_TIME_COMBO_INPUT_CLASS}
      />
      <button
        type="button"
        aria-label={chooseAriaLabel}
        aria-expanded={menuOpen}
        aria-haspopup="listbox"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onMenuToggle}
        className="absolute right-0 top-0 flex h-full w-9 shrink-0 items-center justify-center rounded-r-[10px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        <ChevronDown className="size-4" strokeWidth={2} aria-hidden />
      </button>
      {menuOpen ? (
        <div
          role="listbox"
          className={cn("absolute left-0 right-0 top-[calc(100%+4px)] z-[60] max-h-48 overflow-y-auto", MENU_SURFACE_CLASS)}
        >
          {options.map((o) => (
            <button
              key={o}
              type="button"
              role="option"
              aria-selected={o === value}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPickOption(o)}
              className={cn(WORKFLOW_MENU_BUTTON_ROW_CLASS, "tabular-nums")}
            >
              <span className="min-w-0 flex-1">{o}</span>
              {o === value ? <Check aria-hidden className={cn(MENU_TRAILING_ICON_CLASS, "text-[var(--text-primary)]")} /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function WorkflowScheduleDayOfMonthComboboxRow({
  nodeId,
  definitionId,
  scheduleDayOfMonth,
  onPatchDefinition,
}: {
  nodeId: string;
  definitionId: string;
  scheduleDayOfMonth: number | undefined;
  onPatchDefinition: (id: string, patch: TriggerDefinitionPatch) => void;
}) {
  const { t } = useTranslation("common");
  const initial = String(scheduleDayOfMonth ?? 1);
  const [draft, setDraft] = useState(initial);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setDraft(String(scheduleDayOfMonth ?? 1));
  }, [definitionId, scheduleDayOfMonth]);

  const commit = useCallback(() => {
    const next = workflowNormalizeDayOfMonthDraft(draft);
    setDraft(next);
    onPatchDefinition(definitionId, { scheduleDayOfMonth: Number(next) });
  }, [draft, definitionId, onPatchDefinition]);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const pick = useCallback(
    (opt: string) => {
      setDraft(opt);
      onPatchDefinition(definitionId, { scheduleDayOfMonth: Number(opt) });
      closeMenu();
    },
    [definitionId, onPatchDefinition, closeMenu],
  );

  return (
    <div className="flex flex-col gap-1.5">
      <p
        id={`wf-trigger-dom-legend-${nodeId}-${definitionId}`}
        className="text-small font-medium leading-[1.25] text-[var(--text-muted)]"
      >
        {t("workflow.dayOfMonth", "Day of month")}
      </p>
      <div className="flex w-full min-w-0" role="group" aria-labelledby={`wf-trigger-dom-legend-${nodeId}-${definitionId}`}>
        <WorkflowScheduleTimePartField
          id={`wf-trigger-dom-${nodeId}-${definitionId}`}
          srLabel={t("workflow.dayOfMonthRange", "Day of month (1–31)")}
          chooseAriaLabel={t("workflow.openDayOfMonthList", "Open day-of-month list")}
          placeholder="1"
          value={draft}
          onDraftChange={setDraft}
          onBlurCommit={commit}
          options={WORKFLOW_SCHEDULE_DAY_OF_MONTH_OPTIONS}
          menuOpen={menuOpen}
          onMenuToggle={() => setMenuOpen((o) => !o)}
          onCloseMenu={closeMenu}
          onPickOption={pick}
          maxLength={2}
        />
      </div>
    </div>
  );
}

export function WorkflowScheduleTimeComboboxRow({
  nodeId,
  definitionId,
  scheduleTimeLocal,
  onPatchDefinition,
}: {
  nodeId: string;
  definitionId: string;
  scheduleTimeLocal?: string;
  onPatchDefinition: (id: string, patch: TriggerDefinitionPatch) => void;
}) {
  const { t } = useTranslation("common");
  const [hourDraft, setHourDraft] = useState(() => workflowScheduleTimePartsForDisplay(scheduleTimeLocal).hour);
  const [minuteDraft, setMinuteDraft] = useState(() => workflowScheduleTimePartsForDisplay(scheduleTimeLocal).minute);
  const [openField, setOpenField] = useState<null | "hour" | "minute">(null);

  useEffect(() => {
    const p = workflowScheduleTimePartsForDisplay(scheduleTimeLocal);
    setHourDraft(p.hour);
    setMinuteDraft(p.minute);
  }, [definitionId, scheduleTimeLocal]);

  useEffect(() => {
    const p = workflowParseScheduleTimeParts(scheduleTimeLocal);
    if (p.hour === "" || p.minute === "") {
      onPatchDefinition(definitionId, { scheduleTimeLocal: "09:00" });
    }
  }, [definitionId, scheduleTimeLocal, onPatchDefinition]);

  const commit = useCallback(() => {
    const h = workflowNormalizeHourString(hourDraft) ?? "09";
    const m = workflowNormalizeMinuteString(minuteDraft) ?? "00";
    setHourDraft(h);
    setMinuteDraft(m);
    onPatchDefinition(definitionId, { scheduleTimeLocal: `${h}:${m}` });
  }, [hourDraft, minuteDraft, definitionId, onPatchDefinition]);

  const closeMenus = useCallback(() => setOpenField(null), []);

  const pickHour = useCallback(
    (h: string) => {
      setHourDraft(h);
      const m = workflowNormalizeMinuteString(minuteDraft) ?? "00";
      setMinuteDraft(m);
      onPatchDefinition(definitionId, { scheduleTimeLocal: `${h}:${m}` });
      closeMenus();
    },
    [minuteDraft, definitionId, onPatchDefinition, closeMenus],
  );

  const pickMinute = useCallback(
    (m: string) => {
      setMinuteDraft(m);
      const h = workflowNormalizeHourString(hourDraft) ?? "09";
      setHourDraft(h);
      onPatchDefinition(definitionId, { scheduleTimeLocal: `${h}:${m}` });
      closeMenus();
    },
    [hourDraft, definitionId, onPatchDefinition, closeMenus],
  );

  return (
    <div className="flex flex-col gap-1.5">
      <p
        id={`wf-trigger-time-legend-${nodeId}-${definitionId}`}
        className="text-small font-medium leading-[1.25] text-[var(--text-muted)]"
      >
        {t("workflow.time", "Time")}
      </p>
      <div
        className="flex w-full min-w-0 items-stretch gap-2"
        role="group"
        aria-labelledby={`wf-trigger-time-legend-${nodeId}-${definitionId}`}
      >
        <WorkflowScheduleTimePartField
          id={`wf-trigger-time-h-${nodeId}-${definitionId}`}
          srLabel={t("workflow.hour24h", "Hour (24h)")}
          chooseAriaLabel={t("workflow.openHourList", "Open hour list")}
          placeholder="09"
          value={hourDraft}
          onDraftChange={setHourDraft}
          onBlurCommit={commit}
          options={WORKFLOW_SCHEDULE_HOUR_OPTIONS}
          menuOpen={openField === "hour"}
          onMenuToggle={() => setOpenField((cur) => (cur === "hour" ? null : "hour"))}
          onCloseMenu={closeMenus}
          onPickOption={pickHour}
        />
        <span
          className="flex shrink-0 items-center pb-px text-body font-medium text-[var(--text-disabled)]"
          aria-hidden
        >
          :
        </span>
        <WorkflowScheduleTimePartField
          id={`wf-trigger-time-m-${nodeId}-${definitionId}`}
          srLabel={t("workflow.minute", "Minute")}
          chooseAriaLabel={t("workflow.openMinuteList", "Open minute list")}
          placeholder="00"
          value={minuteDraft}
          onDraftChange={setMinuteDraft}
          onBlurCommit={commit}
          options={WORKFLOW_SCHEDULE_MINUTE_OPTIONS}
          menuOpen={openField === "minute"}
          onMenuToggle={() => setOpenField((cur) => (cur === "minute" ? null : "minute"))}
          onCloseMenu={closeMenus}
          onPickOption={pickMinute}
        />
      </div>
    </div>
  );
}

/** One tile in the empty-trigger picker (Schedule / Webhook). */
export function WorkflowTriggerKindTile({
  label,
  description,
  Icon,
  onClick,
  disabled = false,
  disabledTitle,
  emphasized = false,
  className,
}: {
  label: string;
  description: string;
  Icon: LucideIcon;
  onClick?: () => void;
  disabled?: boolean;
  disabledTitle?: string;
  /** Dark inverse tile (primary pick), matching the Schedule Figma treatment. */
  emphasized?: boolean;
  /** Append-only layout hook (e.g. `col-span-2` in the picker grid). */
  className?: string;
}) {
  const { t } = useTranslation("common");
  if (disabled) {
    return (
      <Tooltip label={disabledTitle ?? t("workflow.comingSoon", "Coming soon")}>
        {/* aria-disabled, not disabled: a disabled button swallows the hover and
            focus its reason needs, and a wrapper would leave the picker grid. */}
        <button
          type="button"
          aria-disabled="true"
          className={cn(
            "flex cursor-not-allowed flex-col items-start gap-2 rounded-[10px] border border-dashed border-[var(--border-default)] bg-[var(--bg-secondary)] p-[13px] text-left opacity-70 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
            className,
          )}
        >
          <div className="flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] p-px">
            <Icon className="size-[19px] shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
          </div>
          <div className="flex flex-col gap-0">
            <span
              className="text-body font-medium text-[var(--text-muted)]"
            >
              {label}
            </span>
            <span
              className="text-small font-medium leading-[1.25] text-[var(--text-disabled)]"
            >
              {description}
            </span>
          </div>
        </button>
      </Tooltip>
    );
  }

  if (emphasized) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "flex flex-col items-start gap-2 rounded-[10px] border border-solid border-[var(--border-default)] p-[13px] text-left transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
          className,
        )}
        style={{ backgroundColor: WORKFLOW_INVERSE_BG }}
      >
        <div
          className="flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border border-solid p-px"
          style={{
            backgroundColor: WORKFLOW_INVERSE_BG,
            borderColor: "var(--text-secondary)",
          }}
        >
          <Icon className="size-[19.2px] shrink-0 text-[var(--text-inverse)]" strokeWidth={2} aria-hidden />
        </div>
        <div className="flex flex-col gap-0">
          <span
            className="text-body font-medium text-[var(--text-inverse)]"
          >
            {label}
          </span>
          <span
            className="text-small font-medium leading-[1.25] text-[var(--text-disabled)]"
          >
            {description}
          </span>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-col items-start gap-2 rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)] p-[13px] text-left transition-colors hover:bg-[var(--bg-tertiary)]/50 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
        className,
      )}
    >
      <div className="flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] p-px">
        <Icon className="size-[19px] shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
      </div>
      <div className="flex flex-col gap-0">
        <span
          className="text-body font-medium text-[var(--text-muted)]"
        >
          {label}
        </span>
        <span
          className="text-small font-medium leading-[1.25] text-[var(--text-disabled)]"
        >
          {description}
        </span>
      </div>
    </button>
  );
}

type Pt = { x: number; y: number };
type OccupiedNode = Pt & WorkflowNodeCollisionSize;

function workflowNodesOverlap(
  a: Pt,
  b: Pt,
  sizeA: WorkflowNodeCollisionSize = WORKFLOW_NODE_DEFAULT_SIZE,
  sizeB: WorkflowNodeCollisionSize = WORKFLOW_NODE_DEFAULT_SIZE,
): boolean {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return (
    dx <
      (sizeA.w + sizeB.w) / 2 + WORKFLOW_NODE_PORT_OUTSET * 2 + WORKFLOW_NODE_COLLISION_GAP &&
    dy <
      (sizeA.h + sizeB.h) / 2 + WORKFLOW_NODE_PORT_OUTSET * 2 + WORKFLOW_NODE_COLLISION_GAP
  );
}

function findNonOverlappingWorldPosition(
  desired: Pt,
  occupied: OccupiedNode[],
  selfSize: WorkflowNodeCollisionSize = WORKFLOW_NODE_DEFAULT_SIZE,
): Pt {
  if (!occupied.some((p) => workflowNodesOverlap(desired, p, selfSize, p))) return desired;
  // Fine-grained radial step so the nudge lands just outside the overlap zone
  // instead of jumping a full node-width away on the first ring.
  const step = WORKFLOW_NODE_COLLISION_GAP * 4;
  for (let ring = 1; ring <= 400; ring++) {
    const samples = Math.max(12, ring * 8);
    for (let i = 0; i < samples; i++) {
      const angle = (i / samples) * Math.PI * 2;
      const candidate = {
        x: desired.x + Math.cos(angle) * step * ring,
        y: desired.y + Math.sin(angle) * step * ring,
      };
      if (!occupied.some((p) => workflowNodesOverlap(candidate, p, selfSize, p))) return candidate;
    }
  }
  return { x: desired.x + step * 64, y: desired.y };
}

/** Figma `4240:223830` — icon pill opens from ⋯, portaled above the node so canvas overflow does not clip it. */
function WorkflowNodeKebabMenu({
  ariaLabel,
  onDuplicate,
  onDelete,
}: {
  ariaLabel: string;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation("common");
  const overlayContainer = useOverlayContainer();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuPortalRef = useRef<HTMLDivElement>(null);
  const [menuFixed, setMenuFixed] = useState<{ bottom: number; right: number } | null>(null);

  const updateMenuPosition = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const btn = wrap.querySelector("button");
    if (!(btn instanceof HTMLElement)) return;
    const node = wrap.closest("[data-workflow-node]");
    const nodeRect = node instanceof HTMLElement ? node.getBoundingClientRect() : btn.getBoundingClientRect();
    const gap = 8;
    /** Toolbar bottom sits `gap` px above the node top (fixed positioning uses `bottom` from viewport). */
    const next = {
      bottom: window.innerHeight - nodeRect.top + gap,
      right: window.innerWidth - nodeRect.right,
    };
    // Defer past layout so we don't nest setState with Floating UI flushSync (React 19).
    // Skip the update when nothing moved so the tracking loop below doesn't
    // re-render every frame.
    queueMicrotask(() =>
      setMenuFixed((prev) =>
        prev && prev.bottom === next.bottom && prev.right === next.right ? prev : next,
      ),
    );
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      queueMicrotask(() => setMenuFixed(null));
      return;
    }
    updateMenuPosition();
    // The node moves under wheel-zoom / minimap pans (CSS transforms), which
    // fire no resize/scroll events — track the anchor rect every frame while
    // the menu is open so the pill never detaches from its node.
    let raf = requestAnimationFrame(function track() {
      updateMenuPosition();
      raf = requestAnimationFrame(track);
    });
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: PointerEvent) => {
      const el = wrapRef.current;
      const t = e.target as Node;
      if (el && el.contains(t)) return;
      if (menuPortalRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onDoc, true);
    return () => document.removeEventListener("pointerdown", onDoc, true);
  }, [open]);

  const menuPanel = open && menuFixed ? (
    <div
      ref={menuPortalRef}
      role="toolbar"
      aria-label={ariaLabel}
      className="fixed z-[300] flex items-start gap-2 overflow-hidden rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)] p-1.5 shadow-bevel-soft"
      style={{ bottom: menuFixed.bottom, right: menuFixed.right }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Tooltip label={t("workflow.duplicate", "Duplicate")}>
        <button
          type="button"
          aria-label={t("workflow.duplicateNode", "Duplicate node")}
          onClick={(e) => {
            e.stopPropagation();
            onDuplicate();
            setOpen(false);
          }}
          className="flex size-[26px] shrink-0 items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[color-mix(in_srgb,var(--text-primary)_7%,transparent)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <Copy className="size-[18px]" strokeWidth={1.5} aria-hidden />
        </button>
      </Tooltip>
      <Tooltip label={t("workflow.delete", "Delete")}>
        <button
          type="button"
          aria-label={t("workflow.deleteNode", "Delete node")}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
            setOpen(false);
          }}
          className="flex size-[26px] shrink-0 items-center justify-center rounded-[6px] text-[var(--accent-red)] transition-colors hover:bg-[var(--accent-red-tint)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <Trash2 className="size-[18px]" strokeWidth={1.5} aria-hidden />
        </button>
      </Tooltip>
    </div>
  ) : null;

  return (
    <div ref={wrapRef} className="relative z-[45] shrink-0" data-workflow-node-menu>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={ariaLabel}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="flex size-5 shrink-0 items-center justify-center rounded-[7px] text-[var(--text-secondary)] transition-colors hover:bg-[color-mix(in_srgb,var(--text-primary)_7%,transparent)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        <MoreHorizontal className="size-4" strokeWidth={2} aria-hidden />
      </button>
      {typeof document !== "undefined" && menuPanel ? createPortal(menuPanel, overlayContainer ?? document.body) : null}
    </div>
  );
}

/**
 * Run-mode node chrome - when the host supplies `runOverlay` this frame
 * supersedes the canvasTestRun-derived treatment entirely. Visual contract
 * (research-locked, do not "fix"): pending / skipped / cancelled are three
 * DISTINCT greys (dashed disabled / 40% opacity + slash / solid muted);
 * waiting is amber and must never resemble skipped; rejected is amber-family
 * terminal, never red.
 */
function WorkflowNodeRunOverlayFrame({
  overlay,
  isSelected,
  clock,
  iterationBadge = null,
  children,
}: {
  overlay: RunNodeOverlay;
  isSelected?: boolean;
  /** Bumped ~10×/s while anything is running so the elapsed label updates. */
  clock?: number;
  /** Distinct loop-iteration count - renders an "xN" chip when > 1. */
  iterationBadge?: number | null;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("common");
  const ring = isSelected
    ? "ring-2 ring-[var(--accent-orange)] ring-offset-2 ring-offset-[var(--bg-primary)]"
    : "";
  const insetSoft =
    "pointer-events-none absolute inset-0 z-[1] rounded-[12px] shadow-bevel-soft";
  const badgeClass =
    "absolute -left-1.5 -top-1.5 z-[6] flex size-[18px] items-center justify-center rounded-full border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] shadow-sm";
  const iterationChip =
    iterationBadge != null && iterationBadge > 1 ? (
      <Tooltip label={t("workflow.loopIterations", "{{count}} loop iterations", { count: iterationBadge })}>
        <span
          className="absolute -right-1.5 -top-1.5 z-[6] rounded-full border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-1.5 font-mono text-caption leading-[16px] tracking-mono tabular-nums text-[var(--text-secondary)] shadow-sm"
        >
          x{iterationBadge}
        </span>
      </Tooltip>
    ) : null;

  if (overlay.kind === "running" || overlay.kind === "failed" || overlay.kind === "waiting") {
    // The halo is a spread shadow on the node itself rather than a bordered
    // wrapper: it follows the node's own corners exactly (radius + spread), adds
    // no layout, so the node keeps its size and its ports stay on its edge.
    const halo =
      overlay.kind === "running"
        ? "shadow-[0_0_0_3px_var(--accent-blue-tint)]"
        : overlay.kind === "failed"
          ? "shadow-[0_0_0_3px_var(--accent-red-tint)]"
          : "shadow-[0_0_0_3px_var(--accent-yellow-tint)]";
    const inner =
      overlay.kind === "running"
        ? "border-[var(--accent-blue)]"
        : overlay.kind === "failed"
          ? "border-[var(--accent-red)]"
          : "border-[var(--accent-dark-yellow)]";
    const startedAt = overlay.kind === "running" ? overlay.startedAt : null;
    const elapsedSec = startedAt != null ? Math.max(0, (Date.now() - startedAt) / 1000) : null;
    const elapsedLabel =
      elapsedSec == null ? null : elapsedSec < 10 ? elapsedSec.toFixed(1) : elapsedSec.toFixed(0);
    return (
      <div className="relative w-full shrink-0" data-workflow-test-run-tick={clock ?? 0}>
        {overlay.kind === "running" ? (
          <>
            {/* No aria-live: the 100ms elapsed tick would flood screen readers. */}
            <p
              className="mb-1 text-caption font-medium leading-[14px] text-[var(--text-disabled)]"
            >
              {elapsedLabel != null ? t("workflow.runningElapsed", "Running... ⋅ {{elapsed}}s elapsed", { elapsed: elapsedLabel }) : t("workflow.running", "Running...")}
            </p>
            <span className="sr-only" role="status">
              {t("workflow.running", "Running...")}
            </span>
          </>
        ) : null}
        <div className="relative">
          <div
            data-workflow-node
            className={`relative flex w-full shrink-0 flex-col gap-1 overflow-visible rounded-[12px] border border-solid ${inner} ${halo} bg-[var(--bg-secondary)] p-1 ${ring}`}
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 z-0 rounded-[12px] bg-[var(--bg-secondary)]"
            />
            <div className="relative z-[5] flex flex-col gap-1">{children}</div>
            <div aria-hidden className={insetSoft} />
          </div>
          {overlay.kind === "failed" ? (
            <Tooltip label={t("workflow.failed", "Failed")}>
              <span className={badgeClass}>
                <TriangleAlert className="size-3 text-[var(--accent-red)]" strokeWidth={2} aria-hidden />
                <span className="sr-only">{t("workflow.failed", "Failed")}</span>
              </span>
            </Tooltip>
          ) : overlay.kind === "waiting" ? (
            <Tooltip label={t("workflow.waitingForApproval", "Waiting for approval")}>
              <span className={badgeClass}>
                <Pause className="size-2.5 text-[var(--accent-dark-yellow)]" strokeWidth={2.5} aria-hidden />
                <span className="sr-only">{t("workflow.waitingForApproval", "Waiting for approval")}</span>
              </span>
            </Tooltip>
          ) : null}
          {iterationChip}
        </div>
      </div>
    );
  }

  const skipped = overlay.kind === "skipped";
  const skippedLabel =
    overlay.kind === "skipped"
      ? overlay.reason === "condition"
        ? t("workflow.skippedBranch", "Skipped: the condition didn't choose this step")
        : t("workflow.didNotRun", "Did not run - the run stopped before this node")
      : null;
  const container =
    overlay.kind === "pending"
      ? "border-dashed border-[var(--text-disabled)] bg-[var(--bg-secondary)]"
      : skipped
        ? "border-solid border-[var(--border-default)] bg-[var(--bg-secondary)] opacity-40"
        : overlay.kind === "cancelled"
          ? "border-solid border-[var(--text-muted)] bg-[var(--bg-secondary)]"
          : overlay.kind === "succeeded"
            ? "border-solid border-[var(--accent-green)] bg-[var(--accent-green-tint)]"
            : "border-solid border-[var(--accent-dark-yellow)] bg-[var(--accent-yellow-tint)]";
  // Tints are translucent - layer them over bg-secondary like the completed
  // test-run chrome so the canvas dot grid never shows through.
  const dupStyle =
    overlay.kind === "succeeded"
      ? {
          backgroundImage:
            "linear-gradient(90deg, var(--accent-green-tint) 0%, var(--accent-green-tint) 100%), linear-gradient(90deg, var(--bg-secondary) 0%, var(--bg-secondary) 100%)",
        }
      : overlay.kind === "rejected"
        ? {
            backgroundImage:
              "linear-gradient(90deg, var(--accent-yellow-tint) 0%, var(--accent-yellow-tint) 100%), linear-gradient(90deg, var(--bg-secondary) 0%, var(--bg-secondary) 100%)",
          }
        : undefined;
  return (
    <Tooltip label={skippedLabel ?? undefined}>
      <div
        className="relative w-full shrink-0"
      >
        <div
          data-workflow-node
          className={`relative flex w-full shrink-0 flex-col gap-1 overflow-visible rounded-[12px] border ${container} p-1 ${ring}`}
        >
          <div
            aria-hidden
            className={`pointer-events-none absolute inset-0 z-0 rounded-[12px] ${dupStyle ? "" : "bg-[var(--bg-secondary)]"}`}
            style={dupStyle}
          />
          <div className="relative z-[5] flex flex-col gap-1">{children}</div>
          <div aria-hidden className={insetSoft} />
        </div>
        {skipped ? (
          <span className={badgeClass}>
            <Slash className="size-2.5 text-[var(--text-muted)]" strokeWidth={2.5} aria-hidden />
            <span className="sr-only">{skippedLabel}</span>
          </span>
        ) : null}
        {iterationChip}
      </div>
    </Tooltip>
  );
}

/** Canvas trigger node — same chrome as agent nodes (Figma `4050:111488` family). */
function WorkflowTriggerNode({
  isSelected,
  trigger,
  canvasTriggerTestRun,
  canvasTestRunClock,
  runStep = null,
  runExecutions = null,
  showRunPayloads = true,
  runOverlay = null,
  runIterationBadge = null,
  expanded: expandedProp,
  onExpandedChange,
  onDuplicate,
  onDelete,
}: WorkflowNodeExpansionProps & {
  isSelected?: boolean;
  trigger: CanvasTrigger;
  /** Same running / completed treatment as agent canvas test (shorter duration in the batch runner). */
  canvasTriggerTestRun?: WorkflowAgentCanvasTestRunState | null;
  canvasTestRunClock?: number;
  runStep?: RunStepDetail | null;
  /** Every execution of this node in the run, oldest first. */
  runExecutions?: RunStepDetail[] | null;
  /** False redacts the run I/O on the card (viewer may not see payloads). */
  showRunPayloads?: boolean;
  /** Run-mode execution overlay - supersedes the canvasTestRun chrome when set. */
  runOverlay?: RunNodeOverlay | null;
  runIterationBadge?: number | null;
  onDuplicate?: () => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation("common");
  const [expanded, toggleExpanded] = useWorkflowNodeExpanded(expandedProp, onExpandedChange);
  const instanceTitle = workflowTriggerPrimaryLabel(trigger);
  const subtitle = workflowTriggerSecondaryLabel(trigger);
  const summaryRows = workflowTriggerSummaryRows(trigger);
  const pills = workflowNodeOutputPills(runStep?.outputData);
  const emptyNote = t("workflow.noExtraSettings", "No extra settings");

  const headerRow = (
    <div className="mb-0.5 flex min-w-[100px] w-full items-center justify-between gap-1">
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <div className="flex size-5 shrink-0 items-center justify-center rounded-[7px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-px">
          <Zap className="size-3 shrink-0" {...WORKFLOW_ZAP_SOLID} aria-hidden />
        </div>
        <p
          className="min-w-0 flex-1 truncate text-body font-medium text-[var(--text-secondary)]"
        >
          {t("workflow.trigger", "Trigger")}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <WorkflowNodeExpandToggle expanded={expanded} onToggle={toggleExpanded} />
        {onDuplicate && onDelete ? (
          <WorkflowNodeKebabMenu ariaLabel={t("workflow.triggerOptions", "Trigger options")} onDuplicate={onDuplicate} onDelete={onDelete} />
        ) : null}
      </div>
    </div>
  );

  const summary = (
    <div className="w-full shrink-0 rounded-[7px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-1.5 py-1.5">
      <WorkflowNodeSummary
        title={instanceTitle}
        subtitle={subtitle}
        expanded={expanded}
        rows={summaryRows}
        outputPills={pills}
        runStep={runStep}
        runExecutions={runExecutions}
        showPayloads={showRunPayloads}
        emptyNote={emptyNote}
      />
    </div>
  );

  const testPhase = canvasTriggerTestRun?.phase;
  const showTestRunChrome = testPhase === "running" || testPhase === "completed";
  const insetSoft =
    "pointer-events-none absolute inset-0 z-[1] rounded-[12px] shadow-bevel-soft";

  const triggerTestInner = (
    <div className="w-full shrink-0 rounded-[7px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-1.5 py-1">
      <p
        className="text-small font-medium leading-[1.25] text-[var(--text-muted)]"
        aria-live="polite"
      >
        {t("workflow.triggered", "triggered")}
      </p>
    </div>
  );

  if (runOverlay) {
    return (
      <WorkflowNodeRunOverlayFrame
        overlay={runOverlay}
        isSelected={isSelected}
        clock={canvasTestRunClock}
        iterationBadge={runIterationBadge}
      >
        {headerRow}
        {summary}
      </WorkflowNodeRunOverlayFrame>
    );
  }

  if (showTestRunChrome && testPhase === "running") {
    return (
      <div
        className="relative w-full shrink-0"
        data-workflow-test-run-tick={canvasTestRunClock ?? 0}
      >
        {/* Halo as a spread shadow on the node, as in WorkflowNodeRunOverlayFrame. */}
        <div
          data-workflow-node
          className={`relative flex w-full shrink-0 flex-col gap-1 overflow-visible rounded-[12px] border border-solid border-[var(--accent-blue)] bg-[var(--bg-secondary)] p-1 shadow-[0_0_0_3px_var(--accent-blue-tint)] ${
            isSelected ? "ring-2 ring-[var(--accent-orange)] ring-offset-2 ring-offset-[var(--bg-primary)]" : ""
          }`}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-0 rounded-[12px] bg-[var(--bg-secondary)]"
          />
          <div className="relative z-[5] flex flex-col gap-1">
            {headerRow}
            {triggerTestInner}
            {summary}
          </div>
          <div aria-hidden className={insetSoft} />
        </div>
      </div>
    );
  }

  if (showTestRunChrome && testPhase === "completed") {
    return (
      <div
        data-workflow-node
        className={`relative flex w-full shrink-0 flex-col gap-1 overflow-visible rounded-[12px] border border-solid border-[var(--accent-green)] bg-[var(--accent-green-tint)] p-1 ${
          isSelected ? "ring-2 ring-[var(--accent-orange)] ring-offset-2 ring-offset-[var(--bg-primary)]" : ""
        }`}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-0 rounded-[12px]"
          style={{
            backgroundImage:
              "linear-gradient(90deg, var(--accent-green-tint) 0%, var(--accent-green-tint) 100%), linear-gradient(90deg, var(--bg-secondary) 0%, var(--bg-secondary) 100%)",
          }}
        />
        <div className="relative z-[5] flex flex-col gap-1">
          {headerRow}
          {triggerTestInner}
          {summary}
        </div>
        <div aria-hidden className={insetSoft} />
      </div>
    );
  }

  return (
    <div
      data-workflow-node
      className={`relative flex w-full shrink-0 flex-col gap-1 overflow-visible rounded-[12px] border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)] p-1 ${isSelected ? "ring-2 ring-[var(--accent-orange)] ring-offset-2 ring-offset-[var(--bg-primary)]" : ""}`}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0 rounded-[12px] bg-[var(--bg-secondary)]"
      />
      <div className="relative z-[5] flex flex-col gap-1">
        {headerRow}
        {summary}
      </div>
      <div aria-hidden className={insetSoft} />
    </div>
  );
}

function WorkflowAgentInputsTray({
  variables,
  requiredInfo,
  searchesDataroom,
}: {
  variables: string[];
  requiredInfo: string[];
  searchesDataroom: boolean;
}) {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);
  if (variables.length === 0 && requiredInfo.length === 0 && !searchesDataroom) return null;
  const inputCount = variables.length + (searchesDataroom ? 1 : 0);
  const rowClass =
    "flex min-w-0 items-center gap-1.5 rounded-[6px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-1.5 py-1 text-[11px]";
  const atRun = <span className="shrink-0 text-[var(--text-muted)]">{t("workflow.variables.filledAtRun", "Filled at run")}</span>;
  return (
    <div className="flex w-full flex-col gap-1" onPointerDown={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1 rounded-[7px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-1.5 py-1 text-left text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        <Braces className="size-3 shrink-0" strokeWidth={2} aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          {[
            inputCount > 0
              ? t("workflow.variables.count", { count: inputCount, defaultValue: "{{count}} inputs at run" })
              : null,
            requiredInfo.length > 0
              ? t("workflow.requiredInfo.chip", { count: requiredInfo.length, defaultValue: "{{count}} required" })
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {open ? <ChevronDown className="size-3 shrink-0" aria-hidden /> : <ChevronRight className="size-3 shrink-0" aria-hidden />}
      </button>
      {open ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {variables.map((name) => (
            <li key={name} className={rowClass}>
              <TextCursorInput className="size-3 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
              <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-secondary)]">{name}</span>
              {atRun}
            </li>
          ))}
          {searchesDataroom ? (
            <li className={rowClass}>
              <Database className="size-3 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
              <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-secondary)]">{t("workflow.dataroomScope", "Data Room folders and files")}</span>
              {atRun}
            </li>
          ) : null}
          {requiredInfo.map((item) => (
            <li key={`required-${item}`} className={rowClass}>
              <CircleDashed className="size-3 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
              <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-secondary)]">{item}</span>
              <span className="shrink-0 text-[var(--text-muted)]">{t("workflow.requiredInfo.row", "Required")}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function agentSearchesDataroom(agent: CanvasAgent, toolAgentInfoById: ReadonlyMap<string, { toolAgent: ToolAgent }>): boolean {
  if (agent.agentId == null) return false;
  const allowed = agent.enabledToolIds?.length
    ? agent.enabledToolIds.includes("dataroom.search")
    : !agent.disabledToolIds?.includes("dataroom.search");
  if (!allowed) return false;
  return toolAgentInfoById.get(agent.agentId)?.toolAgent.toolIds.includes("dataroom.search") === true;
}

/** Figma `4050:111488` — canvas agent node */
function WorkflowAgentNode({
  isSelected,
  assigned,
  libraryName,
  definitions,
  integration,
  libraryVisual = null,
  promptOverride,
  nodeInput,
  outputFormat,
  enabledToolIds,
  mergeStrategy,
  onFailure,
  model,
  toolCount,
  canvasAgentTestRun,
  canvasTestRunClock,
  runStep = null,
  runExecutions = null,
  showRunPayloads = true,
  runOverlay = null,
  runIterationBadge = null,
  agentNumber,
  version = null,
  modelLogo = false,
  variables = [],
  requiredInfo = [],
  searchesDataroom = false,
  expanded: expandedProp,
  onExpandedChange,
  onDuplicate,
  onDelete,
}: WorkflowNodeExpansionProps & {
  isSelected?: boolean;
  assigned?: boolean;
  libraryName?: string;
  variables?: string[];
  requiredInfo?: string[];
  searchesDataroom?: boolean;
  definitions?: TriggerDefinition[];
  /** Stable position label ("Agent_1", "Agent_2", …) — shown as the node kind label. */
  agentNumber?: string;
  /** The linked agent's source draft version ("v3"), shown after its name; null when unknown. */
  version?: string | null;
  /** Show the model with its family's logo and without the host prefix (full id on hover). */
  modelLogo?: boolean;
  /** Set when this node's `agentId` is a tool agent — brand icon + Integration/Bundle chip (v2 §4). */
  integration?: { iconSlug: string; bundle: boolean } | null;
  /** Real library-agent icon + color (agent-setting identity) — overrides the Figma preset icon. */
  libraryVisual?: { Icon: LucideIcon; color?: string } | null;
  promptOverride?: string | null;
  /** User-message template (`input`) — shown in expanded summary when set. */
  nodeInput?: string | null;
  outputFormat?: string | null;
  enabledToolIds?: string[];
  /** Join policy set on the node (`CanvasAgent.mergeStrategy`). */
  mergeStrategy?: JoinMergeStrategy;
  /** Fan-out failure policy set on the node (`CanvasAgent.onFailure`). */
  onFailure?: FanOutOnFailure;
  /** Chat model from the linked library agent (Lyzr-style subtitle). */
  model?: string | null;
  /** Tool-agent action count when linked to a tool agent. */
  toolCount?: number | null;
  /** When set, replaces idle chrome with Figma running (`4240:223847`) or completed (`4055:111652`) test-run visuals. */
  canvasAgentTestRun?: WorkflowAgentCanvasTestRunState | null;
  /** Bumped ~10×/s while any agent is in `running` so elapsed time updates on the canvas. */
  canvasTestRunClock?: number;
  runStep?: RunStepDetail | null;
  /** Every execution of this node in the run, oldest first (loops yield many). */
  runExecutions?: RunStepDetail[] | null;
  /** False redacts the run I/O on the card (viewer may not see payloads). */
  showRunPayloads?: boolean;
  /** Run-mode execution overlay - supersedes the canvasTestRun chrome when set. */
  runOverlay?: RunNodeOverlay | null;
  runIterationBadge?: number | null;
  onDuplicate?: () => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation("common");
  const [expanded, toggleExpanded] = useWorkflowNodeExpanded(expandedProp, onExpandedChange);
  const linked = assigned === true && libraryName != null && libraryName.length > 0;
  const instanceTitle = workflowAgentNodeTitle({ assigned, libraryName });
  const HeaderIcon =
    linked && !integration ? libraryVisual?.Icon : undefined;
  const ResolvedHeaderIcon =
    HeaderIcon ?? workflowAgentNodeHeaderIcon(libraryName, linked);
  const headerIconClass = integration
    ? "size-3 shrink-0"
    : `size-3 shrink-0 ${workflowAgentLibraryIconClass(libraryName, linked)}`;
  const headerIconStyle =
    !integration && linked && libraryVisual?.color ? { color: libraryVisual.color } : undefined;

  const summaryInput: WorkflowAgentSummaryInput = {
    linked,
    model,
    toolCount,
    enabledToolIds,
    promptOverride,
    nodeInput,
    outputFormat,
    definitions,
    mergeStrategy,
    onFailure,
  };
  const subtitle = workflowAgentNodeSubtitle(summaryInput);
  const modelId = model?.trim();
  const subtitleContent =
    modelLogo && linked && modelId && subtitle === modelId ? (
      // The host prefix ("gemini/") moves to the tooltip; the logo already names the family.
      <Tooltip label={modelId} side="bottom" align="start">
        <span className="inline-flex max-w-full items-center gap-1.5 align-middle">
          <ModelLogo model={{ id: modelId, provider: modelId.split("/")[0] }} className="size-4 shrink-0" brand />
          <span className="truncate">{modelId.split("/").pop()}</span>
        </span>
      </Tooltip>
    ) : null;
  const summaryRows = workflowAgentSummaryRows(summaryInput);
  const pills = workflowNodeOutputPills(runStep?.outputData);
  // A linked agent with no node-level overrides still deserves feedback on expand.
  const emptyNote = linked ? t("workflow.noNodeOverrides", "No node overrides") : null;

  const testPhase = canvasAgentTestRun?.phase;
  const showTestRunChrome = testPhase === "running" || testPhase === "completed";

  const headerRow = (
    <div className="mb-0.5 flex min-w-[100px] w-full items-center justify-between gap-1">
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <div className="flex size-5 shrink-0 items-center justify-center rounded-[7px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)]">
          {integration ? (
            <ProviderIcon slug={integration.iconSlug} size={12} className="shrink-0" />
          ) : (
            <ResolvedHeaderIcon className={headerIconClass} style={headerIconStyle} strokeWidth={2} aria-hidden />
          )}
        </div>
        <p
          className="min-w-0 flex-1 truncate text-body font-medium text-[var(--text-secondary)]"
        >
          {agentNumber ?? t("workflow.agentLabel", "Agent")}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <WorkflowNodeExpandToggle expanded={expanded} onToggle={toggleExpanded} />
        {onDuplicate && onDelete ? (
          <WorkflowNodeKebabMenu ariaLabel={t("workflow.agentOptions", "Agent options")} onDuplicate={onDuplicate} onDelete={onDelete} />
        ) : null}
      </div>
    </div>
  );

  const summary = (
    <div className="w-full shrink-0 rounded-[7px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-1.5 py-1.5">
      <WorkflowNodeSummary
        title={instanceTitle}
        titleBadge={linked && version ? <VersionBadge>{version}</VersionBadge> : null}
        subtitle={subtitle}
        subtitleContent={subtitleContent}
        expanded={expanded}
        rows={summaryRows}
        outputPills={pills}
        runStep={runStep}
        runExecutions={runExecutions}
        showPayloads={showRunPayloads}
        emptyNote={emptyNote}
      />
    </div>
  );

  const inputsTray = (
    <WorkflowAgentInputsTray variables={variables} requiredInfo={requiredInfo} searchesDataroom={searchesDataroom} />
  );

  const insetSoft =
    "pointer-events-none absolute inset-0 z-[1] rounded-[12px] shadow-bevel-soft";

  if (runOverlay) {
    return (
      <WorkflowNodeRunOverlayFrame
        overlay={runOverlay}
        isSelected={isSelected}
        clock={canvasTestRunClock}
        iterationBadge={runIterationBadge}
      >
        {headerRow}
        {summary}
        {inputsTray}
      </WorkflowNodeRunOverlayFrame>
    );
  }

  if (showTestRunChrome && testPhase === "running") {
    const startedAt = canvasAgentTestRun?.phase === "running" ? canvasAgentTestRun.startedAt : Date.now();
    const elapsedSec = Math.max(0, (Date.now() - startedAt) / 1000);
    const elapsedLabel = elapsedSec < 10 ? elapsedSec.toFixed(1) : elapsedSec.toFixed(0);
    return (
      <div
        className="relative w-full shrink-0"
        data-workflow-test-run-tick={canvasTestRunClock ?? 0}
      >
        {/* No aria-live here: the 100ms elapsed tick would flood screen readers.
            The one-shot status element below announces the phase change instead. */}
        <p
          className="mb-1 text-caption font-medium leading-[14px] text-[var(--text-disabled)]"
        >
          {t("workflow.runningElapsed", "Running... ⋅ {{elapsed}}s elapsed", { elapsed: elapsedLabel })}
        </p>
        <span className="sr-only" role="status">
          {t("workflow.running", "Running...")}
        </span>
        {/* Halo as a spread shadow on the node, as in WorkflowNodeRunOverlayFrame. */}
        <div
          data-workflow-node
          className={`relative flex w-full shrink-0 flex-col gap-1 overflow-visible rounded-[12px] border border-solid border-[var(--accent-blue)] bg-[var(--bg-secondary)] p-1 shadow-[0_0_0_3px_var(--accent-blue-tint)] ${
            isSelected ? "ring-2 ring-[var(--accent-orange)] ring-offset-2 ring-offset-[var(--bg-primary)]" : ""
          }`}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-0 rounded-[12px] bg-[var(--bg-secondary)]"
          />
          <div className="relative z-[5] flex flex-col gap-1">
            {headerRow}
            {summary}
            {inputsTray}
          </div>
          <div aria-hidden className={insetSoft} />
        </div>
      </div>
    );
  }

  if (showTestRunChrome && testPhase === "completed") {
    return (
      <div
        data-workflow-node
        className={`relative flex w-full shrink-0 flex-col gap-1 overflow-visible rounded-[12px] border border-solid border-[var(--accent-green)] bg-[var(--accent-green-tint)] p-1 ${
          isSelected ? "ring-2 ring-[var(--accent-orange)] ring-offset-2 ring-offset-[var(--bg-primary)]" : ""
        }`}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-0 rounded-[12px]"
          style={{
            backgroundImage:
              "linear-gradient(90deg, var(--accent-green-tint) 0%, var(--accent-green-tint) 100%), linear-gradient(90deg, var(--bg-secondary) 0%, var(--bg-secondary) 100%)",
          }}
        />
        <div className="relative z-[5] flex flex-col gap-1">
          {headerRow}
          {summary}
          {inputsTray}
        </div>
        <div aria-hidden className={insetSoft} />
      </div>
    );
  }

  return (
    <div
      data-workflow-node
      className={`relative flex w-full shrink-0 flex-col gap-1 overflow-visible rounded-[12px] border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)] p-1 ${isSelected ? "ring-2 ring-[var(--accent-orange)] ring-offset-2 ring-offset-[var(--bg-primary)]" : ""}`}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0 rounded-[12px] bg-[var(--bg-secondary)]"
      />
      <div className="relative z-[5] flex flex-col gap-1">
        {headerRow}
        {summary}
        {inputsTray}
      </div>
      <div aria-hidden className={insetSoft} />
    </div>
  );
}

/** Canvas human-approval node — same chrome as trigger/agent nodes. */
function WorkflowHumanNode({
  isSelected,
  prompt,
  mergeStrategy,
  onFailure,
  canvasTestRun,
  runStep = null,
  runExecutions = null,
  showRunPayloads = true,
  runOverlay = null,
  runIterationBadge = null,
  approval = null,
  expanded: expandedProp,
  onExpandedChange,
  onDuplicate,
  onDelete,
}: WorkflowNodeExpansionProps & {
  isSelected?: boolean;
  /** Approver instruction stored on the checkpoint (`CanvasHuman.prompt`). */
  prompt?: string;
  /** Join policy set on the node (`CanvasHuman.mergeStrategy`). */
  mergeStrategy?: JoinMergeStrategy;
  /** Fan-out failure policy set on the node (`CanvasHuman.onFailure`). */
  onFailure?: FanOutOnFailure;
  canvasTestRun?: WorkflowHumanCanvasTestRunState | null;
  runStep?: RunStepDetail | null;
  /** Every execution of this node in the run, oldest first. */
  runExecutions?: RunStepDetail[] | null;
  /** False redacts the run I/O on the card (viewer may not see payloads). */
  showRunPayloads?: boolean;
  /** Run-mode execution overlay - supersedes the canvasTestRun chrome when set. */
  runOverlay?: RunNodeOverlay | null;
  runIterationBadge?: number | null;
  /** Decide the checkpoint from the node itself while it waits. Comments and
   *  re-run stay in the overview panel's CheckpointApprovalCard. */
  approval?: {
    canDecide: boolean;
    busy: boolean;
    onDecide: (decision: "approved" | "rejected") => void;
    /** Set when the input must be reviewed first; replaces Approve and Reject. */
    onReview?: () => void;
  } | null;
  onDuplicate?: () => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation("common");
  const [expanded, toggleExpanded] = useWorkflowNodeExpanded(expandedProp, onExpandedChange);
  const insetSoft =
    "pointer-events-none absolute inset-0 z-[1] rounded-[12px] shadow-bevel-soft";
  const waiting = canvasTestRun?.phase === "waiting";
  const completed = canvasTestRun?.phase === "completed";
  const rejected = canvasTestRun?.phase === "rejected";
  const stateClass = waiting
    ? "border-[var(--accent-dark-yellow)] bg-[var(--accent-yellow-tint)]"
    : rejected
      ? "border-[var(--accent-red)] bg-[var(--accent-red-tint)]"
      : completed
        ? "border-[var(--accent-green)] bg-[var(--accent-green-tint)]"
        : "border-[var(--border-default)] bg-[var(--bg-secondary)]";
  const ringClass = isSelected ? "ring-2 ring-[var(--accent-orange)] ring-offset-2 ring-offset-[var(--bg-primary)]" : "";
  const expandLines = workflowHumanSummaryRows({ prompt, mergeStrategy, onFailure });
  const checkpointEmptyNote = t("workflow.noInstructionsSet", "No instructions set");
  const headerRow = (
    <div className="mb-0.5 flex min-w-[100px] w-full items-center justify-between gap-1">
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <div className="flex size-5 shrink-0 items-center justify-center rounded-[7px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-px">
          <UserCheck className="size-3 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
        </div>
        <p
          className="min-w-0 flex-1 truncate text-body font-medium text-[var(--text-secondary)]"
        >
          {t("workflow.human", "Human")}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <WorkflowNodeExpandToggle expanded={expanded} onToggle={toggleExpanded} />
        {onDuplicate && onDelete ? (
          <WorkflowNodeKebabMenu ariaLabel={t("workflow.checkpointOptions", "Checkpoint options")} onDuplicate={onDuplicate} onDelete={onDelete} />
        ) : null}
      </div>
    </div>
  );
  const checkpointSummary = (subtitle: string) => (
    <div className="w-full shrink-0 rounded-[7px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-1.5 py-1.5">
      <WorkflowNodeSummary
        title={t("workflow.checkpoint", "Checkpoint")}
        subtitle={subtitle}
        expanded={expanded}
        rows={expandLines}
        outputPills={workflowNodeOutputPills(runStep?.outputData)}
        runStep={runStep}
        runExecutions={runExecutions}
        showPayloads={showRunPayloads}
        inputLabel={t("workflow.toReview", "To review")}
        emptyNote={checkpointEmptyNote}
      />
    </div>
  );
  // Deciding from the node saves a trip to the overview panel while the run is
  // paused right here. The node shell starts a drag/selection on pointerdown
  // and the read-only graph is itself a role=button that selects on click and
  // on Enter/Space - so pointer AND key events have to stop at these buttons,
  // or deciding would also grab the node (and the shell's preventDefault would
  // swallow the keyboard activation outright).
  const decide = (decision: "approved" | "rejected") => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    approval?.onDecide(decision);
  };
  const stopPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => e.stopPropagation();
  const stopKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => e.stopPropagation();
  const decisionDisabled = approval != null && (approval.busy || !approval.canDecide);
  const affirmativeClass =
    "h-6 rounded-[8px] border border-solid border-[var(--accent-green)]/30 bg-[var(--accent-green-tint)] px-2 text-[11px] text-[var(--accent-green)] hover:bg-[var(--accent-green)] hover:text-[var(--text-inverse)]";
  const onReview = approval?.onReview;
  const approvalRow =
    onReview != null ? (
      <div className="flex w-full shrink-0 items-center justify-end gap-1.5">
        <Button
          variant="outline"
          size="sm"
          disabled={decisionDisabled}
          onPointerDown={stopPointerDown}
          onKeyDown={stopKeyDown}
          onClick={(e) => {
            e.stopPropagation();
            onReview();
          }}
          className={affirmativeClass}
        >
          {t("workflow.approval.review", "Review")}
        </Button>
      </div>
    ) : approval != null ? (
      <div className="flex w-full shrink-0 items-center justify-end gap-1.5">
        <Button
          variant="outline"
          size="sm"
          aria-label={t("workflow.rejectCheckpoint", "Reject checkpoint")}
          disabled={decisionDisabled}
          onPointerDown={stopPointerDown}
          onKeyDown={stopKeyDown}
          onClick={decide("rejected")}
          className="h-6 rounded-[8px] px-2 text-[11px] text-[var(--accent-red)]"
        >
          {t("workflow.reject", "Reject")}
        </Button>
        {/* Built on `outline`, not `secondary`: the affirmative is a green
            tinted button (destructive's shape, inverted), and secondary would
            keep its own `active:` grey and paint over the tint mid-press. */}
        <Button
          variant="outline"
          size="sm"
          aria-label={t("workflow.approveCheckpoint", "Approve checkpoint")}
          disabled={decisionDisabled}
          onPointerDown={stopPointerDown}
          onKeyDown={stopKeyDown}
          onClick={decide("approved")}
          className={affirmativeClass}
        >
          {t("workflow.approve", "Approve")}
        </Button>
      </div>
    ) : null;
  if (runOverlay) {
    return (
      <WorkflowNodeRunOverlayFrame
        overlay={runOverlay}
        isSelected={isSelected}
        iterationBadge={runIterationBadge}
      >
        {headerRow}
        {checkpointSummary(
          runOverlay.kind === "waiting"
            ? t("workflow.waitingForApproval", "Waiting for approval")
            : runOverlay.kind === "rejected"
              ? t("workflow.rejected", "Rejected")
              : runOverlay.kind === "succeeded"
                ? t("workflow.approved", "Approved")
                : t("workflow.pausesForHumanApproval", "Pauses for human approval"),
        )}
        {runOverlay.kind === "waiting" ? approvalRow : null}
      </WorkflowNodeRunOverlayFrame>
    );
  }
  return (
    <div
      data-workflow-node
      className={`relative flex w-full shrink-0 flex-col gap-1 overflow-visible rounded-[12px] border border-solid p-1 ${stateClass} ${ringClass}`}
    >
      <div aria-hidden className={`pointer-events-none absolute inset-0 z-0 rounded-[12px] ${stateClass}`} />
      <div className="relative z-[5] flex flex-col gap-1">
        {headerRow}
        {checkpointSummary(
          waiting
            ? t("workflow.waitingForApproval", "Waiting for approval")
            : rejected
              ? t("workflow.rejected", "Rejected")
              : completed
                ? t("workflow.approved", "Approved")
                : t("workflow.pausesForHumanApproval", "Pauses for human approval"),
        )}
        {waiting ? approvalRow : null}
      </div>
      <div aria-hidden className={insetSoft} />
    </div>
  );
}

function WorkflowFileUploadNode({
  isSelected,
  download = false,
  preset = false,
  presetLocation = null,
  prompt,
  mergeStrategy,
  onFailure,
  canvasTestRun,
  runStep = null,
  runExecutions = null,
  showRunPayloads = true,
  runOverlay = null,
  runIterationBadge = null,
  expanded: expandedProp,
  onExpandedChange,
  onDuplicate,
  onDelete,
}: WorkflowNodeExpansionProps & {
  isSelected?: boolean;
  download?: boolean;
  preset?: boolean;
  presetLocation?: string | null;
  prompt?: string;
  mergeStrategy?: JoinMergeStrategy;
  onFailure?: FanOutOnFailure;
  canvasTestRun?: WorkflowHumanCanvasTestRunState | null;
  runStep?: RunStepDetail | null;
  runExecutions?: RunStepDetail[] | null;
  showRunPayloads?: boolean;
  runOverlay?: RunNodeOverlay | null;
  runIterationBadge?: number | null;
  onDuplicate?: () => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation("common");
  const [expanded, toggleExpanded] = useWorkflowNodeExpanded(expandedProp, onExpandedChange);
  const insetSoft =
    "pointer-events-none absolute inset-0 z-[1] rounded-[12px] shadow-bevel-soft";
  const waiting = canvasTestRun?.phase === "waiting";
  const completed = canvasTestRun?.phase === "completed";
  const rejected = canvasTestRun?.phase === "rejected";
  const stateClass = waiting
    ? "border-[var(--accent-dark-yellow)] bg-[var(--accent-yellow-tint)]"
    : rejected
      ? "border-[var(--accent-red)] bg-[var(--accent-red-tint)]"
      : completed
        ? "border-[var(--accent-green)] bg-[var(--accent-green-tint)]"
        : "border-[var(--border-default)] bg-[var(--bg-secondary)]";
  const ringClass = isSelected ? "ring-2 ring-[var(--accent-orange)] ring-offset-2 ring-offset-[var(--bg-primary)]" : "";
  const expandLines = workflowFileUploadSummaryRows({ prompt, mergeStrategy, onFailure });
  const fileUploadEmptyNote = download
    ? t("workflow.noDownloadInstructionsSet", "No download instructions set")
    : t("workflow.noUploadInstructionsSet", "No upload instructions set");
  const NodeIcon = download ? Download : Upload;
  const nodeTitle = fileNodeTitle({ download, preset });
  const presetSubtitle = download
    ? presetLocation
      ? t("workflow.savesToLocation", { location: presetLocation, defaultValue: "Saves to {{location}}" })
      : t("workflow.presetFolderMissing", "Choose a folder to save to")
    : presetLocation
      ? t("workflow.readsLocation", { location: presetLocation, defaultValue: "Reads {{location}}" })
      : t("workflow.presetFileMissing", "Choose a file to read");
  const subtitleFor = (phase: "waiting" | "rejected" | "succeeded" | "idle") =>
    phase === "waiting"
      ? download
        ? t("workflow.waitingForSaveChoice", "Choose where to save")
        : t("workflow.waitingForUpload", "Waiting for upload")
      : phase === "rejected"
        ? t("workflow.failed", "Failed")
        : phase === "succeeded"
          ? download
            ? t("workflow.fileSaved", "Saved")
            : t("workflow.uploaded", "Uploaded")
          : preset
            ? presetSubtitle
            : download
              ? t("workflow.asksWhereToSave", "Asks where to save")
              : t("workflow.pausesForFileUpload", "Pauses for file upload");
  const headerRow = (
    <div className="mb-0.5 flex min-w-[100px] w-full items-center justify-between gap-1">
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <div className="flex size-5 shrink-0 items-center justify-center rounded-[7px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-px">
          <NodeIcon className="size-3 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
        </div>
        <p
          className="min-w-0 flex-1 truncate text-body font-medium text-[var(--text-secondary)]"
        >
          {nodeTitle}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <WorkflowNodeExpandToggle expanded={expanded} onToggle={toggleExpanded} />
        {onDuplicate && onDelete ? (
          <WorkflowNodeKebabMenu ariaLabel={t("workflow.fileUploadOptions", "Upload file options")} onDuplicate={onDuplicate} onDelete={onDelete} />
        ) : null}
      </div>
    </div>
  );
  const fileUploadSummary = (subtitle: string) => (
    <div className="w-full shrink-0 rounded-[7px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-1.5 py-1.5">
      <WorkflowNodeSummary
        title={nodeTitle}
        subtitle={subtitle}
        expanded={expanded}
        rows={expandLines}
        outputPills={workflowNodeOutputPills(runStep?.outputData)}
        runStep={runStep}
        runExecutions={runExecutions}
        showPayloads={showRunPayloads}
        inputLabel={download ? t("workflow.toSave", "To save") : t("workflow.toUpload", "To upload")}
        emptyNote={fileUploadEmptyNote}
      />
    </div>
  );
  if (runOverlay) {
    return (
      <WorkflowNodeRunOverlayFrame
        overlay={runOverlay}
        isSelected={isSelected}
        iterationBadge={runIterationBadge}
      >
        {headerRow}
        {fileUploadSummary(
          subtitleFor(
            runOverlay.kind === "waiting" || runOverlay.kind === "rejected" || runOverlay.kind === "succeeded"
              ? runOverlay.kind
              : "idle",
          ),
        )}
      </WorkflowNodeRunOverlayFrame>
    );
  }
  return (
    <div
      data-workflow-node
      className={`relative flex w-full shrink-0 flex-col gap-1 overflow-visible rounded-[12px] border border-solid p-1 ${stateClass} ${ringClass}`}
    >
      <div aria-hidden className={`pointer-events-none absolute inset-0 z-0 rounded-[12px] ${stateClass}`} />
      <div className="relative z-[5] flex flex-col gap-1">
        {headerRow}
        {fileUploadSummary(subtitleFor(waiting ? "waiting" : rejected ? "rejected" : completed ? "succeeded" : "idle"))}
      </div>
      <div aria-hidden className={insetSoft} />
    </div>
  );
}

type Pan = CanvasPan;

type Camera = CanvasCamera;

function clampZoom(z: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
}

function zoomAtViewportPoint(nextZoom: number, vx: number, vy: number, prevPan: Pan, prevZoom: number): Camera {
  const z = clampZoom(nextZoom);
  const worldX = (vx - prevPan.x) / prevZoom;
  const worldY = (vy - prevPan.y) / prevZoom;
  return {
    zoom: z,
    pan: { x: vx - worldX * z, y: vy - worldY * z },
  };
}

function centerPanForZoom(z: number, viewportW: number, viewportH: number): Pan {
  return {
    x: (viewportW - CANVAS_WORLD_PX * z) / 2,
    y: (viewportH - CANVAS_WORLD_PX * z) / 2,
  };
}

/** Imperative handle the editor route drives the canvas with (panel-host node focus + trigger add). */
export type WorkflowCanvasApi = {
  focusNode: (kind: CanvasNodeKind, id: string) => void;
  /** Add a trigger node at the visible canvas centre and select it, exactly
   *  like the palette's Trigger item. No-op while a trigger already exists
   *  (same single-trigger invariant the palette enforces by disabling). */
  addTrigger: () => void;
};

export function WorkflowCanvas({
  store,
  graphActions,
  agentOptions,
  toolAgents,
  connectedProviders,
  onGraphChange,
  runStepStatusByNodeId = null,
  engineRunActive = false,
  executionSteps = null,
  autoCenterOnMount,
  apiRef,
  onNodeActivated,
  interactionsDisabled = false,
  rightOcclusionPx = 0,
  checkDock,
  checkMessages,
  agentPanelMenu = false,
}: {
  /** Canvas graph/selection/camera store - owned by the editor route (single panel host). */
  store: WorkflowCanvasStore;
  /** Inspector-only graph mutation handlers - owned by the editor route so the route-rendered
   *  node inspectors (panel host) can call the same handlers. */
  graphActions: WorkflowGraphActions;
  /** Center the world on mount - true only for the first canvas of a fresh page (no camera to restore). */
  autoCenterOnMount?: boolean;
  /** Agent-library options for the picker; falls back to the demo presets when empty. */
  agentOptions?: AgentPickerOption[];
  /** Seeded tool agent templates — palette section, node badges, inspector template group. */
  toolAgents?: ToolAgent[];
  /** Provider slugs the org has connected — "Not connected" hints on inspector tool toggles. */
  connectedProviders?: string[];
  /** Fired after every graph mutation (node add/move/delete, edge change, inspector edit). */
  onGraphChange?: (graph: CanvasGraph) => void;
  /** Imperative handle the route uses to focus a node (centre + select) and add a trigger. */
  apiRef?: MutableRefObject<WorkflowCanvasApi | null>;
  /** Engine step statuses keyed by node id (from ExecutionTrace SSE). */
  runStepStatusByNodeId?: Record<string, string> | null;
  /** True while a full engine run is in flight - drives the node chrome only. */
  engineRunActive?: boolean;
  /** Engine run steps — node chrome (running/completed borders, step chips). */
  executionSteps?: RunStepDetail[] | null;
  /** Fired on every node pointer-select, even when the node was already selected -
   *  lets the host reopen a collapsed panel. */
  onNodeActivated?: () => void;
  /** True while the host hides the canvas (non-canvas editor modes) - silences the
   *  document-level keyboard shortcuts that `inert` on the wrapper cannot block. */
  interactionsDisabled?: boolean;
  /** Width of the host's right-hand overlay drawer, which floats above the
   *  canvas instead of taking width from it. Centering and fitting subtract it
   *  so nothing lands underneath. 0 when the drawer is closed. */
  rightOcclusionPx?: number;
  /** Host-composed check pill (Check + Run actions). The canvas only places
   *  it: bottom-center of the visible strip, dodging both drawers. */
  checkDock?: React.ReactNode;
  /** Host-composed check verdict (WorkflowCheckMessages), stacked directly
   *  above the dock at bottom-center of the visible strip. Content and
   *  dismissal live with the host's state. */
  checkMessages?: React.ReactNode;
  /** `workflow-agent-panel-menu`, read by the host route: the canvas stays router-free. */
  agentPanelMenu?: boolean;
}) {
  const { t } = useTranslation("common");
  const viewportRef = useRef<HTMLDivElement>(null);
  const interactionsDisabledRef = useRef(interactionsDisabled);
  interactionsDisabledRef.current = interactionsDisabled;
  const rightOcclusionRef = useRef(rightOcclusionPx);
  rightOcclusionRef.current = rightOcclusionPx;
  const cameraRef = useRef<Camera>({ pan: { x: 0, y: 0 }, zoom: 1 });
  // Same treatment on the left: the palette drawer floats above the canvas, so
  // measure it rather than re-deriving its `w-[...]` literal here. Collapsed it
  // is still laid out (translated out of frame), hence the explicit 0.
  const paletteRef = useRef<HTMLElement | null>(null);
  const paletteWidth = useElementWidth(paletteRef, WORKFLOW_PALETTE_WIDTH_PX);
  // Internal single-node clipboard (Cmd/Ctrl+C/V). Triggers are not copyable —
  // only agent / checkpoint nodes. No edges: a single node has none internal.
  const nodeClipboardRef = useRef<
    { kind: "agent"; node: CanvasAgent } | { kind: "human"; node: CanvasHuman } | { kind: "file_upload"; node: CanvasFileUpload } | null
  >(null);
  // Last pointer position (client coords) so paste lands under the cursor. The
  // wiring pointermove listener only runs mid-wire, so track it independently.
  const lastPointerClientRef = useRef<{ x: number; y: number } | null>(null);
  /** rAF handle for the "Compact spacing" glide, so a second press restarts it cleanly. */
  const compactTweenRef = useRef<number | null>(null);
  const {
    camera,
    setCamera,
    selectedAgentId,
    setSelectedAgentId,
    selectedTriggerId,
    setSelectedTriggerId,
    setSelectedDefinitionId,
    selectedHumanId,
    setSelectedHumanId,
    selectedFileUploadId,
    setSelectedFileUploadId,
    triggers,
    setTriggers,
    agents,
    setAgents,
    humans,
    setHumans,
    fileUploads,
    setFileUploads,
    edges,
    setEdges,
    wireFrom,
    setWireFrom,
    wireCursor,
    setWireCursor,
    draggingCanvasNode,
    setDraggingCanvasNode,
    canUndo,
    canRedo,
    pushHistory,
    undo,
    redo,
    setGraph,
  } = store;
  cameraRef.current = camera;
  const [canvasGrabbing, setCanvasGrabbing] = useState(false);
  const [canvasFullscreen, setCanvasFullscreen] = useState(false);
  const panDragRef = useRef<{ active: boolean; px: number; py: number; startClientX: number; startClientY: number }>({
    active: false,
    px: 0,
    py: 0,
    startClientX: 0,
    startClientY: 0,
  });
  // Palette drawer: collapsed slides the sidebar out of frame and the expand
  // button joins the top of the canvas toolbar column.
  const [paletteCollapsed, setPaletteCollapsed] = useState(false);
  /**
   * Canvas width the open palette covers - drives the camera and the chrome
   * offsets. Fullscreen zeroes it: both drawers live outside the element that
   * goes fullscreen, so nothing is covering the canvas and dodging a drawer the
   * viewer cannot see would just park the chrome in empty space.
   */
  const leftOcclusionPx =
    paletteCollapsed || canvasFullscreen ? 0 : paletteWidth + WORKFLOW_PALETTE_GUTTER_PX;
  const leftOcclusionRef = useRef(leftOcclusionPx);
  leftOcclusionRef.current = leftOcclusionPx;
  const canvasFullscreenRef = useRef(canvasFullscreen);
  canvasFullscreenRef.current = canvasFullscreen;
  /** How much of the viewport each drawer currently covers. One source of truth
   *  so the fit camera and the "is the graph still on screen" test agree. */
  const canvasOcclusion = useCallback(
    () => ({
      left: leftOcclusionRef.current,
      right: canvasFullscreenRef.current ? 0 : rightOcclusionRef.current,
    }),
    [],
  );
  /** Visible strip of the viewport, i.e. minus whatever the two drawers cover. */
  const canvasStrip = useCallback(
    (viewportW: number) => {
      const occlusion = canvasOcclusion();
      return visibleViewportStrip(viewportW, occlusion.left, occlusion.right);
    },
    [canvasOcclusion],
  );
  const lastFullscreenElementRef = useRef<Element | null>(null);
  const triggersRef = useRef<CanvasTrigger[]>(triggers);
  const agentsRef = useRef<CanvasAgent[]>(agents);
  const humansRef = useRef<CanvasHuman[]>(humans);
  const fileUploadsRef = useRef<CanvasFileUpload[]>(fileUploads);
  triggersRef.current = triggers;
  agentsRef.current = agents;
  humansRef.current = humans;
  fileUploadsRef.current = fileUploads;

  /** Measured shell sizes per `workflowNodeKey` — collision / ports fit each node. */
  const nodeCollisionSizesRef = useRef(new Map<string, WorkflowNodeCollisionSize>());
  const [collisionEpoch, setCollisionEpoch] = useState(0);
  const onCollisionSize = useCallback((key: string, size: WorkflowNodeCollisionSize | null) => {
    if (size == null) {
      if (!nodeCollisionSizesRef.current.has(key)) return;
      nodeCollisionSizesRef.current.delete(key);
      setCollisionEpoch((n) => n + 1);
      return;
    }
    const prev = nodeCollisionSizesRef.current.get(key);
    if (prev && prev.w === size.w && prev.h === size.h) return;
    nodeCollisionSizesRef.current.set(key, size);
    setCollisionEpoch((n) => n + 1);
  }, []);
  const collisionSizeOf = useCallback((kind: CanvasNodeKind, id: string): WorkflowNodeCollisionSize => {
    return nodeCollisionSizesRef.current.get(workflowNodeKey(kind, id)) ?? WORKFLOW_NODE_DEFAULT_SIZE;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- collisionEpoch is deliberate: sizes live in a ref, the epoch bumps this callback's identity so consumers recompute
  }, [collisionEpoch]);
  const collectOccupiedNodes = useCallback(
    (exclude?: { kind: CanvasNodeKind; id: string }): OccupiedNode[] => {
      const out: OccupiedNode[] = [];
      for (const t of triggersRef.current) {
        if (exclude?.kind === "trigger" && exclude.id === t.id) continue;
        const s = collisionSizeOf("trigger", t.id);
        out.push({ x: t.x, y: t.y, w: s.w, h: s.h });
      }
      for (const a of agentsRef.current) {
        if (exclude?.kind === "agent" && exclude.id === a.id) continue;
        const s = collisionSizeOf("agent", a.id);
        out.push({ x: a.x, y: a.y, w: s.w, h: s.h });
      }
      for (const h of humansRef.current) {
        if (exclude?.kind === "human" && exclude.id === h.id) continue;
        const s = collisionSizeOf("human", h.id);
        out.push({ x: h.x, y: h.y, w: s.w, h: s.h });
      }
      for (const f of fileUploadsRef.current) {
        if (exclude?.kind === "file_upload" && exclude.id === f.id) continue;
        const s = collisionSizeOf("file_upload", f.id);
        out.push({ x: f.x, y: f.y, w: s.w, h: s.h });
      }
      return out;
    },
    [collisionSizeOf],
  );

  const [viewportSize, setViewportSize] = useState({ w: 800, h: 600 });
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => setViewportSize({ w: el.clientWidth || 800, h: el.clientHeight || 600 });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const unreachable = useMemo(
    () => findUnreachableNodes(triggers, agents, humans, fileUploads, edges),
    [triggers, agents, humans, fileUploads, edges],
  );
  const unreachableAgentIds = useMemo(() => new Set(unreachable.agentIds), [unreachable]);
  const unreachableHumanIds = useMemo(() => new Set(unreachable.humanIds), [unreachable]);
  const unreachableFileUploadIds = useMemo(() => new Set(unreachable.fileUploadIds), [unreachable]);

  const [expandedNodeKeys, setExpandedNodeKeys] = useState<ReadonlySet<string>>(() => new Set());
  const allNodeKeys = useMemo(
    () => workflowAllNodeKeys(triggers, agents, humans, fileUploads),
    [triggers, agents, humans, fileUploads],
  );
  const allNodesExpanded = workflowAllNodesExpanded(allNodeKeys, expandedNodeKeys);
  const toggleAllNodesExpanded = useCallback(() => {
    setExpandedNodeKeys((prev) => workflowToggleAllExpanded(allNodeKeys, prev));
  }, [allNodeKeys]);
  const setNodeExpanded = useCallback((key: string, next: boolean) => {
    setExpandedNodeKeys((prev) => workflowSetNodeExpanded(prev, key, next));
  }, []);

  /** Per-node execution lists (loops yield one per iteration), oldest first. */
  const executionsByNode = useMemo(
    () => groupExecutionsByNode(executionSteps ?? []),
    [executionSteps],
  );

  const [agentCanvasTestRunById, setAgentCanvasTestRunById] = useState<
    Record<string, WorkflowAgentCanvasTestRunState>
  >({});
  const [triggerCanvasTestRunById, setTriggerCanvasTestRunById] = useState<
    Record<string, WorkflowAgentCanvasTestRunState>
  >({});
  const [humanCanvasTestRunById, setHumanCanvasTestRunById] = useState<
    Record<string, WorkflowHumanCanvasTestRunState>
  >({});
  const [fileUploadCanvasTestRunById, setFileUploadCanvasTestRunById] = useState<
    Record<string, WorkflowHumanCanvasTestRunState>
  >({});
  const [agentTestRunUiTick, setAgentTestRunUiTick] = useState(0);
  /** True while any node is mid-run, from the engine's SSE statuses. Drives the
   *  elapsed-time clock only - the canvas reflects runs, it does not run them. */
  const hasRunningCanvasTest = useMemo(
    () =>
      Object.values(agentCanvasTestRunById).some((s) => s.phase === "running") ||
      Object.values(triggerCanvasTestRunById).some((s) => s.phase === "running"),
    [agentCanvasTestRunById, triggerCanvasTestRunById],
  );

  useEffect(() => {
    if (!hasRunningCanvasTest) return;
    const id = window.setInterval(() => setAgentTestRunUiTick((n) => n + 1), 100);
    return () => window.clearInterval(id);
  }, [hasRunningCanvasTest]);

  useEffect(() => {
    if (selectedTriggerId == null) {
      setSelectedDefinitionId(null);
      return;
    }
    const n = triggers.find((t) => t.id === selectedTriggerId);
    if (!n?.definitions?.length) {
      setSelectedDefinitionId(null);
      return;
    }
    setSelectedDefinitionId((cur) =>
      cur != null && n.definitions.some((d) => d.id === cur) ? cur : n.definitions[0].id,
    );
  }, [selectedTriggerId, triggers, setSelectedDefinitionId]);

  const onGraphChangeRef = useRef(onGraphChange);
  onGraphChangeRef.current = onGraphChange;
  const graphSeededRef = useRef(false);
  useEffect(() => {
    // Skip the seed render; report every mutation after that.
    if (!graphSeededRef.current) {
      graphSeededRef.current = true;
      return;
    }
    onGraphChangeRef.current?.({ triggers, agents, humans, fileUploads, edges });
  }, [triggers, agents, humans, fileUploads, edges]);

  const agentNumberById = useMemo(() => agentNumberMap(agents), [agents]);

  const libraryOptions = useMemo(() => buildWorkflowLibraryOptions(agentOptions), [agentOptions]);
  const canvasAgentIds = useMemo(() => agents.map((a) => a.agentId), [agents]);

  /** Connected provider slugs as a set — null when the feed wasn't supplied (no hints shown). */
  const connectedProviderSet = useMemo<ReadonlySet<string> | null>(
    () => (connectedProviders != null ? new Set(connectedProviders) : null),
    [connectedProviders],
  );

  /** One lookup for everything tool-agent: node badges, inspector tool list (v2 §4/§5). */
  const toolAgentInfoById = useMemo(() => buildToolAgentInfoById(toolAgents), [toolAgents]);


  const wireFromRef = useRef<WireFrom | null>(null);
  wireFromRef.current = wireFrom;
  const edgesRef = useRef<WorkflowEdge[]>(edges);
  edgesRef.current = edges;
  const wireGraphRef = useRef<{ triggers: CanvasTrigger[]; agents: CanvasAgent[]; humans: CanvasHuman[]; fileUploads: CanvasFileUpload[] }>({
    triggers,
    agents,
    humans,
    fileUploads,
  });
  wireGraphRef.current = { triggers, agents, humans, fileUploads };
  /** Node + port the wire would land on if released now — drives snap preview and port highlight. */
  const [wireTarget, setWireTarget] = useState<WireDropTarget | null>(null);
  /** The pointer gesture that armed the wire — release of this pointer decides tap vs drag-connect. */
  const wireGestureRef = useRef<{ pointerId: number; startClient: { x: number; y: number } } | null>(
    null,
  );
  const nodeDragRef = useRef<{
    active: boolean;
    kind: CanvasNodeKind | null;
    id: string | null;
    startClient: { x: number; y: number };
    startNode: { x: number; y: number };
    moved: boolean;
    historyPushed: boolean;
    /** When the grabbed node is part of the multi-selection: start position of
     *  every member, keyed by `workflowNodeKey` — the whole set moves as one. */
    group: Map<string, { kind: CanvasNodeKind; id: string; start: { x: number; y: number } }> | null;
  }>({
    active: false,
    kind: null,
    id: null,
    startClient: { x: 0, y: 0 },
    startNode: { x: 0, y: 0 },
    moved: false,
    historyPushed: false,
    group: null,
  });

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const vp = viewportRef.current;
    if (!vp) return null;
    return clientPointToWorld(clientX, clientY, vp.getBoundingClientRect(), cameraRef.current);
  }, []);

  const screenToWorldRef = useRef(screenToWorld);
  screenToWorldRef.current = screenToWorld;

  // ── Multi-selection (shift-click, shift-drag marquee) ────────────────────────
  // A set of `workflowNodeKey` strings alongside the single-selection ids: the
  // inspector keeps keying off the single ids (and falls back to the overview
  // while a multi-selection is active), while drag/delete act on the whole set.
  const [multiSelectedKeys, setMultiSelectedKeys] = useState<ReadonlySet<string>>(
    WORKFLOW_EMPTY_NODE_KEY_SET,
  );
  const multiSelectedKeysRef = useRef(multiSelectedKeys);
  multiSelectedKeysRef.current = multiSelectedKeys;
  /** Marquee corners in world coords while a shift-drag is in flight (render state). */
  const [marqueeRect, setMarqueeRect] = useState<{
    a: { x: number; y: number };
    b: { x: number; y: number };
  } | null>(null);
  const marqueeRef = useRef<{ start: { x: number; y: number } } | null>(null);
  const clearMultiSelection = useCallback(() => {
    setMultiSelectedKeys((prev) => (prev.size === 0 ? prev : WORKFLOW_EMPTY_NODE_KEY_SET));
  }, []);
  // Shift-click grows the selection from whatever single node is selected, so
  // the callback needs the current single selection without re-binding.
  const singleSelectedKeyRef = useRef<string | null>(null);
  singleSelectedKeyRef.current =
    selectedTriggerId != null
      ? workflowNodeKey("trigger", selectedTriggerId)
      : selectedAgentId != null
        ? workflowNodeKey("agent", selectedAgentId)
        : selectedHumanId != null
          ? workflowNodeKey("human", selectedHumanId)
          : selectedFileUploadId != null
            ? workflowNodeKey("file_upload", selectedFileUploadId)
            : null;
  // Deleting or undoing away a node must not leave its key selected.
  useEffect(() => {
    setMultiSelectedKeys((prev) => workflowPruneNodeKeys(prev, allNodeKeys));
  }, [allNodeKeys]);

  /** World rects of every node (measured node sizes) for wire drop hit-testing. */
  const collectWireNodeRects = useCallback((): WireNodeRect[] => {
    const g = wireGraphRef.current;
    const out: WireNodeRect[] = [];
    for (const t of g.triggers) out.push({ kind: "trigger", id: t.id, x: t.x, y: t.y, ...collisionSizeOf("trigger", t.id) });
    for (const a of g.agents) out.push({ kind: "agent", id: a.id, x: a.x, y: a.y, ...collisionSizeOf("agent", a.id) });
    for (const h of g.humans) out.push({ kind: "human", id: h.id, x: h.x, y: h.y, ...collisionSizeOf("human", h.id) });
    for (const f of g.fileUploads) out.push({ kind: "file_upload", id: f.id, x: f.x, y: f.y, ...collisionSizeOf("file_upload", f.id) });
    return out;
  }, [collisionSizeOf]);

  const computeWireDropTarget = useCallback(
    (wire: WireFrom, world: { x: number; y: number }): WireDropTarget | null =>
      workflowWireDropTarget(wire, world, collectWireNodeRects(), edgesRef.current),
    [collectWireNodeRects],
  );

  /** Land the armed wire on `target` (self/duplicate/cycle guards live in the pure helper). */
  const completeWire = useCallback(
    (target: WireDropTarget) => {
      const w = wireFromRef.current;
      if (!w) return;
      setEdges((es) => workflowEdgesWithWireCompleted(es, w, target, crypto.randomUUID()));
      setWireFrom(null);
    },
    [setEdges, setWireFrom],
  );

  useEffect(() => {
    if (!wireFrom) return;
    const onMove = (ev: PointerEvent) => {
      const p = screenToWorldRef.current(ev.clientX, ev.clientY);
      if (!p) return;
      setWireCursor(p);
      const next = computeWireDropTarget(wireFrom, p);
      setWireTarget((prev) =>
        prev?.kind === next?.kind && prev?.id === next?.id && prev?.side === next?.side ? prev : next,
      );
    };
    document.addEventListener("pointermove", onMove);
    return () => {
      document.removeEventListener("pointermove", onMove);
      setWireTarget(null);
    };
  }, [computeWireDropTarget, setWireCursor, wireFrom]);

  // Drag-to-connect: releasing the pointer that armed the wire connects when a
  // valid node is under the cursor. A tap (no real travel) keeps the wire armed
  // so the original click-port-then-click-port flow still works; a drag released
  // over empty canvas cancels.
  useEffect(() => {
    if (!wireFrom) return;
    const onUp = (ev: PointerEvent) => {
      const g = wireGestureRef.current;
      if (!g || g.pointerId !== ev.pointerId) return;
      wireGestureRef.current = null;
      const travel = Math.hypot(ev.clientX - g.startClient.x, ev.clientY - g.startClient.y);
      if (travel < WIRE_DRAG_TAP_SLOP_PX) return;
      const p = screenToWorldRef.current(ev.clientX, ev.clientY);
      if (!p) {
        setWireFrom(null);
        return;
      }
      const target = computeWireDropTarget(wireFrom, p);
      if (target) {
        completeWire(target);
        return;
      }
      // A sloppy press that wandered but released back over the source node is
      // still a click — keep the wire armed instead of cancelling.
      const src = workflowWireSource(wireFrom);
      const srcRect = collectWireNodeRects().find((n) => n.kind === src.kind && n.id === src.id);
      if (srcRect && workflowPointInNodeRect(p, srcRect, WIRE_DROP_NODE_SLACK)) return;
      setWireFrom(null);
    };
    const onCancel = (ev: PointerEvent) => {
      const g = wireGestureRef.current;
      if (!g || g.pointerId !== ev.pointerId) return;
      wireGestureRef.current = null;
      setWireFrom(null);
    };
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onCancel);
    return () => {
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onCancel);
    };
  }, [collectWireNodeRects, completeWire, computeWireDropTarget, setWireFrom, wireFrom]);

  // Esc clears an in-progress wire; with no wire it deselects the current node
  // (the aside falls back to the workflow overview). Skips while a form field
  // has focus so Esc there stays a field-level gesture.
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (interactionsDisabledRef.current) return;
      if (ev.key !== "Escape") return;
      if (wireFrom != null) {
        setWireFrom(null);
        return;
      }
      const t = ev.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.tagName === "SELECT" ||
          t.isContentEditable)
      )
        return;
      // An Escape aimed at a dialog/menu/listbox above the editor (e.g. dismissing a
      // ConfirmDialog) must not also fall through to deselecting the canvas node — this
      // listener runs in registration order, ahead of the dialog's own handler.
      if (t && t.closest('[role="dialog"], [role="menu"], [role="listbox"]')) return;
      graphActions.clearNodeSelection();
      clearMultiSelection();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [wireFrom, setWireFrom, graphActions, clearMultiSelection]);

  const onWorkflowOutputPortPointerDown = useCallback(
    (kind: CanvasNodeKind, id: string) =>
      (side: PortSide, e: React.PointerEvent<HTMLButtonElement>) => {
        e.preventDefault();
        const p = screenToWorld(e.clientX, e.clientY);
        if (!p) return;
        const w = wireFromRef.current;
        if (w?.mode === "upstream") {
          if (w.toKind === kind && w.toId === id) {
            setWireFrom(null);
            return;
          }
          completeWire({ kind, id, side });
          return;
        }
        wireGestureRef.current = { pointerId: e.pointerId, startClient: { x: e.clientX, y: e.clientY } };
        setWireFrom({ mode: "downstream", fromKind: kind, fromId: id, fromSide: side });
        setWireCursor(p);
      },
    [completeWire, screenToWorld, setWireFrom, setWireCursor],
  );

  const onWorkflowInputPortPointerDown = useCallback(
    (toKind: CanvasNodeKind, toId: string) => {
      return (side: PortSide, e: React.PointerEvent<HTMLButtonElement>) => {
        e.preventDefault();
        const w = wireFromRef.current;
        if (!w) {
          const p = screenToWorld(e.clientX, e.clientY);
          if (!p) return;
          wireGestureRef.current = { pointerId: e.pointerId, startClient: { x: e.clientX, y: e.clientY } };
          setWireFrom({ mode: "upstream", toKind, toId, toSide: side });
          setWireCursor(p);
          return;
        }
        if (w.mode === "upstream") {
          if (w.toKind === toKind && w.toId === toId) setWireFrom(null);
          return;
        }
        if (w.fromKind === toKind && w.fromId === toId) {
          setWireFrom(null);
          return;
        }
        completeWire({ kind: toKind, id: toId, side });
      };
    },
    [completeWire, screenToWorld, setWireFrom, setWireCursor],
  );

  const appendTriggerAtWorld = useCallback(
    (worldX: number, worldY: number, opts?: { initialDefinitionKind?: TriggerPickerKind }) => {
      const newId = crypto.randomUUID();
      const defId = crypto.randomUUID();
      const kind = opts?.initialDefinitionKind;
      const firstDef: TriggerDefinition = {
        id: defId,
        ...(kind != null ? defaultsForTriggerKind(kind) : {}),
      };
      setTriggers((ts) => {
        const occupied = collectOccupiedNodes();
        const p = findNonOverlappingWorldPosition(
          { x: worldX, y: worldY },
          occupied,
          WORKFLOW_NODE_DEFAULT_SIZE,
        );
        return [...ts, { id: newId, x: p.x, y: p.y, configured: false, definitions: [firstDef] }];
      });
      setSelectedTriggerId(newId);
      setSelectedDefinitionId(defId);
      setSelectedAgentId(null);
      setSelectedHumanId(null);
      setSelectedFileUploadId(null);
    },
    [collectOccupiedNodes, setSelectedAgentId, setSelectedDefinitionId, setSelectedFileUploadId, setSelectedHumanId, setSelectedTriggerId, setTriggers],
  );

  const appendAgentAtWorld = useCallback(
    (
      worldX: number,
      worldY: number,
      bind?: { agentId?: string; label: string },
      condition = false,
    ) => {
      const newId = crypto.randomUUID();
      setAgents((list) => {
        const occupied = collectOccupiedNodes();
        const p = findNonOverlappingWorldPosition(
          { x: worldX, y: worldY },
          occupied,
          WORKFLOW_NODE_DEFAULT_SIZE,
        );
        const node: CanvasAgent =
          bind != null
            ? {
                id: newId,
                x: p.x,
                y: p.y,
                assigned: true,
                libraryName: bind.label,
                agentId: bind.agentId,
              }
            : { id: newId, x: p.x, y: p.y, assigned: false };
        return [...list, condition ? { ...node, condition: true } : node];
      });
      setSelectedAgentId(newId);
      setSelectedTriggerId(null);
      setSelectedHumanId(null);
      setSelectedFileUploadId(null);
    },
    [collectOccupiedNodes, setAgents, setSelectedAgentId, setSelectedFileUploadId, setSelectedHumanId, setSelectedTriggerId],
  );

  const appendHumanAtWorld = useCallback((worldX: number, worldY: number) => {
    const newId = crypto.randomUUID();
    setHumans((list) => {
      const occupied = collectOccupiedNodes();
      const p = findNonOverlappingWorldPosition(
        { x: worldX, y: worldY },
        occupied,
        WORKFLOW_NODE_DEFAULT_SIZE,
      );
      return [...list, { id: newId, x: p.x, y: p.y }];
    });
    setSelectedHumanId(newId);
    setSelectedAgentId(null);
    setSelectedTriggerId(null);
    setSelectedFileUploadId(null);
  }, [collectOccupiedNodes, setHumans, setSelectedAgentId, setSelectedFileUploadId, setSelectedHumanId, setSelectedTriggerId]);

  const appendFileUploadAtWorld = useCallback((worldX: number, worldY: number, download?: boolean, preset?: boolean) => {
    const newId = crypto.randomUUID();
    setFileUploads((list) => {
      const occupied = collectOccupiedNodes();
      const p = findNonOverlappingWorldPosition(
        { x: worldX, y: worldY },
        occupied,
        WORKFLOW_NODE_DEFAULT_SIZE,
      );
      return [...list, { id: newId, x: p.x, y: p.y, ...(download ? { download } : {}), ...(preset ? { preset } : {}) }];
    });
    setSelectedFileUploadId(newId);
    setSelectedAgentId(null);
    setSelectedTriggerId(null);
    setSelectedHumanId(null);
  }, [collectOccupiedNodes, setFileUploads, setSelectedAgentId, setSelectedFileUploadId, setSelectedHumanId, setSelectedTriggerId]);

  /** Drop test-run chrome for nodes whose library link was cleared (`clearAgentLibrary` lives
   *  in `graphActions` now and has no access to this canvas-local state). */
  useEffect(() => {
    setAgentCanvasTestRunById((prev) => {
      const assigned = new Set(agents.filter((a) => a.assigned === true).map((a) => a.id));
      const stale = Object.keys(prev).filter((id) => !assigned.has(id));
      if (stale.length === 0) return prev;
      const next = { ...prev };
      for (const id of stale) delete next[id];
      return next;
    });
  }, [agents]);

  /** Sync engine SSE step statuses onto canvas node chrome.
   *
   *  The canvas never starts or stops a run - it may only reflect one. Run
   *  controls live in Run mode (`run/run-screen.tsx`), which can show what a
   *  run is actually doing: step IO, console, waterfall, Stop, Retry. A Stop
   *  button next to this effect would be a control on a surface that cannot
   *  show its own consequences, which is exactly why the old bottom dock was
   *  removed. Do not add one back. */
  useEffect(() => {
    if (runStepStatusByNodeId == null) {
      if (!engineRunActive) {
        setAgentCanvasTestRunById({});
        setTriggerCanvasTestRunById({});
        setHumanCanvasTestRunById({});
        setFileUploadCanvasTestRunById({});
      }
      return;
    }
    const now = Date.now();
    const nextRunState = (
      prev: Record<string, WorkflowAgentCanvasTestRunState>,
      ids: Set<string>,
    ) => {
      const next: Record<string, WorkflowAgentCanvasTestRunState> = {};
      for (const [nodeId, status] of Object.entries(runStepStatusByNodeId)) {
        if (!ids.has(nodeId)) continue;
        if (status === "running" || status === "pending") {
          const existing = prev[nodeId];
          next[nodeId] =
            existing?.phase === "running" ? existing : { phase: "running", startedAt: now };
        } else if (status === "succeeded") {
          next[nodeId] = { phase: "completed" };
        }
      }
      return next;
    };
    const agentIds = new Set(agents.map((a) => a.id));
    const triggerIds = new Set(triggers.map((t) => t.id));
    const nextHumans: Record<string, WorkflowHumanCanvasTestRunState> = {};
    for (const [nodeId, status] of Object.entries(runStepStatusByNodeId)) {
      if (!humans.some((h) => h.id === nodeId)) continue;
      if (status === "waiting") {
        nextHumans[nodeId] = { phase: "waiting" };
      } else if (status === "succeeded") {
        nextHumans[nodeId] = { phase: "completed" };
      } else if (status === "failed" || status === "cancelled") {
        nextHumans[nodeId] = { phase: "rejected" };
      }
    }
    const nextFileUploads: Record<string, WorkflowHumanCanvasTestRunState> = {};
    for (const [nodeId, status] of Object.entries(runStepStatusByNodeId)) {
      if (!fileUploads.some((f) => f.id === nodeId)) continue;
      if (status === "waiting") {
        nextFileUploads[nodeId] = { phase: "waiting" };
      } else if (status === "succeeded") {
        nextFileUploads[nodeId] = { phase: "completed" };
      } else if (status === "failed" || status === "cancelled") {
        nextFileUploads[nodeId] = { phase: "rejected" };
      }
    }
    setAgentCanvasTestRunById((prev) => nextRunState(prev, agentIds));
    setTriggerCanvasTestRunById((prev) => nextRunState(prev, triggerIds));
    setHumanCanvasTestRunById(nextHumans);
    setFileUploadCanvasTestRunById(nextFileUploads);
  }, [agents, engineRunActive, fileUploads, humans, runStepStatusByNodeId, triggers]);

  const focusWorkflowNode = useCallback((kind: CanvasNodeKind, id: string) => {
    const vp = viewportRef.current;
    if (!vp || vp.clientWidth <= 0 || vp.clientHeight <= 0) return;
    const center = workflowGetNodeCenter(kind, id, triggersRef.current, agentsRef.current, humansRef.current, fileUploadsRef.current);
    if (!center) return;
    const cam = cameraRef.current;
    const strip = canvasStrip(vp.clientWidth);
    const vh = vp.clientHeight;
    const next = cameraCenteredOn(center, strip.width, vh, cam.zoom, strip.offsetX);
    cameraRef.current = next;
    setCamera(next);
    if (kind === "agent") {
      setSelectedAgentId(id);
      setSelectedTriggerId(null);
      setSelectedHumanId(null);
      setSelectedFileUploadId(null);
    } else if (kind === "human") {
      setSelectedHumanId(id);
      setSelectedAgentId(null);
      setSelectedTriggerId(null);
      setSelectedFileUploadId(null);
    } else if (kind === "file_upload") {
      setSelectedFileUploadId(id);
      setSelectedAgentId(null);
      setSelectedTriggerId(null);
      setSelectedHumanId(null);
    } else {
      const t = triggersRef.current.find((x) => x.id === id);
      setSelectedTriggerId(id);
      setSelectedDefinitionId(t?.definitions[0]?.id ?? null);
      setSelectedAgentId(null);
      setSelectedHumanId(null);
      setSelectedFileUploadId(null);
    }
    onNodeActivated?.();
  }, [canvasStrip, onNodeActivated, setCamera, setSelectedAgentId, setSelectedDefinitionId, setSelectedFileUploadId, setSelectedHumanId, setSelectedTriggerId]);

  const removeTrigger = useCallback((id: string) => {
    const prev = triggersRef.current;
    const idx = prev.findIndex((t) => t.id === id);
    const next = prev.filter((t) => t.id !== id);
    setTriggers(next);
    setTriggerCanvasTestRunById((prevRun) => {
      if (!(id in prevRun)) return prevRun;
      const nextRun: Record<string, WorkflowAgentCanvasTestRunState> = { ...prevRun };
      delete nextRun[id];
      return nextRun;
    });
    setSelectedTriggerId((cur) => {
      if (cur !== id) return cur;
      if (next.length === 0) return null;
      return next[Math.min(Math.max(0, idx), next.length - 1)].id;
    });
    setEdges((es) => es.filter((e) => !(e.fromKind === "trigger" && e.fromId === id) && !(e.toKind === "trigger" && e.toId === id)));
    setWireFrom((w) => {
      if (!w) return null;
      if (w.mode === "downstream" && w.fromKind === "trigger" && w.fromId === id) return null;
      if (w.mode === "upstream" && w.toKind === "trigger" && w.toId === id) return null;
      return w;
    });
  }, [setEdges, setSelectedTriggerId, setTriggers, setWireFrom]);

  const removeAgent = useCallback((id: string) => {
    setAgents((list) => list.filter((a) => a.id !== id));
    setSelectedAgentId((cur) => (cur === id ? null : cur));
    setAgentCanvasTestRunById((prev) => {
      if (!(id in prev)) return prev;
      const next: Record<string, WorkflowAgentCanvasTestRunState> = { ...prev };
      delete next[id];
      return next;
    });
    setEdges((es) => es.filter((e) => !(e.fromKind === "agent" && e.fromId === id) && !(e.toKind === "agent" && e.toId === id)));
    setWireFrom((w) => {
      if (!w) return null;
      if (w.mode === "downstream" && w.fromKind === "agent" && w.fromId === id) return null;
      if (w.mode === "upstream" && w.toKind === "agent" && w.toId === id) return null;
      return w;
    });
  }, [setAgents, setEdges, setSelectedAgentId, setWireFrom]);

  const removeHuman = useCallback((id: string) => {
    setHumans((list) => list.filter((h) => h.id !== id));
    setSelectedHumanId((cur) => (cur === id ? null : cur));
    setEdges((es) => es.filter((e) => !(e.fromKind === "human" && e.fromId === id) && !(e.toKind === "human" && e.toId === id)));
    setWireFrom((w) => {
      if (!w) return null;
      if (w.mode === "downstream" && w.fromKind === "human" && w.fromId === id) return null;
      if (w.mode === "upstream" && w.toKind === "human" && w.toId === id) return null;
      return w;
    });
  }, [setEdges, setHumans, setSelectedHumanId, setWireFrom]);

  const removeFileUpload = useCallback((id: string) => {
    setFileUploads((list) => list.filter((f) => f.id !== id));
    setSelectedFileUploadId((cur) => (cur === id ? null : cur));
    setEdges((es) => es.filter((e) => !(e.fromKind === "file_upload" && e.fromId === id) && !(e.toKind === "file_upload" && e.toId === id)));
    setWireFrom((w) => {
      if (!w) return null;
      if (w.mode === "downstream" && w.fromKind === "file_upload" && w.fromId === id) return null;
      if (w.mode === "upstream" && w.toKind === "file_upload" && w.toId === id) return null;
      return w;
    });
  }, [setEdges, setFileUploads, setSelectedFileUploadId, setWireFrom]);

  const removeEdge = useCallback(
    (edgeId: string) => {
      setEdges((es) => es.filter((e) => e.id !== edgeId));
    },
    [setEdges],
  );

  /** Delete every multi-selected node (and the edges touching them) as ONE undo entry. */
  const removeMultiSelectedNodes = useCallback(() => {
    const keys = multiSelectedKeysRef.current;
    if (keys.size === 0) return;
    const keep = (kind: CanvasNodeKind, id: string) => !keys.has(workflowNodeKey(kind, id));
    setGraph({
      triggers: triggersRef.current.filter((t) => keep("trigger", t.id)),
      agents: agentsRef.current.filter((a) => keep("agent", a.id)),
      humans: humansRef.current.filter((h) => keep("human", h.id)),
      fileUploads: fileUploadsRef.current.filter((f) => keep("file_upload", f.id)),
      edges: edgesRef.current.filter((e) => keep(e.fromKind, e.fromId) && keep(e.toKind, e.toId)),
    });
    setWireFrom((w) => {
      if (!w) return null;
      const src = workflowWireSource(w);
      return keep(src.kind, src.id) ? w : null;
    });
    clearMultiSelection();
  }, [clearMultiSelection, setGraph, setWireFrom]);

  /** Delete whichever single node is selected — the same removal the node's
   *  own menu performs. Returns true if a node was removed, so the key
   *  handler only swallows Delete/Backspace when it actually acted. */
  const removeSelectedNode = useCallback(() => {
    if (selectedAgentId != null) {
      removeAgent(selectedAgentId);
      return true;
    }
    if (selectedTriggerId != null) {
      removeTrigger(selectedTriggerId);
      return true;
    }
    if (selectedHumanId != null) {
      removeHuman(selectedHumanId);
      return true;
    }
    if (selectedFileUploadId != null) {
      removeFileUpload(selectedFileUploadId);
      return true;
    }
    return false;
  }, [
    selectedAgentId,
    selectedTriggerId,
    selectedHumanId,
    selectedFileUploadId,
    removeAgent,
    removeTrigger,
    removeHuman,
    removeFileUpload,
  ]);

  const duplicateHuman = useCallback((id: string) => {
    setHumans((list) => {
      const h = list.find((x) => x.id === id);
      if (!h) return list;
      const newId = crypto.randomUUID();
      const occupied = collectOccupiedNodes();
      const selfSize = collisionSizeOf("human", id);
      const p = findNonOverlappingWorldPosition({ x: h.x + 56, y: h.y + 56 }, occupied, selfSize);
      return [...list, { ...h, id: newId, x: p.x, y: p.y }];
    });
  }, [collectOccupiedNodes, collisionSizeOf, setHumans]);

  const duplicateFileUpload = useCallback((id: string) => {
    setFileUploads((list) => {
      const f = list.find((x) => x.id === id);
      if (!f) return list;
      const newId = crypto.randomUUID();
      const occupied = collectOccupiedNodes();
      const selfSize = collisionSizeOf("file_upload", id);
      const p = findNonOverlappingWorldPosition({ x: f.x + 56, y: f.y + 56 }, occupied, selfSize);
      return [...list, { ...f, id: newId, x: p.x, y: p.y }];
    });
  }, [collectOccupiedNodes, collisionSizeOf, setFileUploads]);

  const duplicateTrigger = useCallback((id: string) => {
    setTriggers((ts) => {
      const t = ts.find((x) => x.id === id);
      if (!t) return ts;
      const newId = crypto.randomUUID();
      const occupied = collectOccupiedNodes();
      const selfSize = collisionSizeOf("trigger", id);
      const p = findNonOverlappingWorldPosition({ x: t.x + 56, y: t.y + 56 }, occupied, selfSize);
      const definitions = t.definitions.map((d) => ({ ...d, id: crypto.randomUUID() }));
      return [...ts, { ...t, id: newId, x: p.x, y: p.y, definitions }];
    });
  }, [collectOccupiedNodes, collisionSizeOf, setTriggers]);

  const duplicateAgent = useCallback((id: string) => {
    setAgents((list) => {
      const a = list.find((x) => x.id === id);
      if (!a) return list;
      const newId = crypto.randomUUID();
      const occupied = collectOccupiedNodes();
      const selfSize = collisionSizeOf("agent", id);
      const p = findNonOverlappingWorldPosition({ x: a.x + 56, y: a.y + 56 }, occupied, selfSize);
      const embedded = a.definitions ?? [];
      const definitions =
        embedded.length > 0
          ? embedded.map((d) => ({ ...d, id: crypto.randomUUID() }))
          : undefined;
      return [
        ...list,
        {
          id: newId,
          x: p.x,
          y: p.y,
          assigned: a.assigned,
          libraryName: a.libraryName,
          agentId: a.agentId,
          promptOverride: a.promptOverride,
          input: a.input,
          outputFormat: a.outputFormat,
          enabledToolIds: a.enabledToolIds,
          ...(definitions ? { definitions } : {}),
        },
      ];
    });
  }, [collectOccupiedNodes, collisionSizeOf, setAgents]);

  const onCanvasNodePointerDown = useCallback(
    (e: React.PointerEvent, kind: CanvasNodeKind, node: CanvasTrigger | CanvasAgent | CanvasHuman | CanvasFileUpload) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest("[data-workflow-node-menu]")) return;
      if ((e.target as HTMLElement).closest("[data-workflow-port]")) return;
      const w = wireFromRef.current;
      if (w) {
        // Clicking another node while a wire is armed lands the wire on that
        // node (auto-picked port) instead of cancelling it.
        const src = workflowWireSource(w);
        if (!(src.kind === kind && src.id === node.id)) {
          const p = screenToWorld(e.clientX, e.clientY);
          const target = p ? computeWireDropTarget(w, p) : null;
          if (target && target.kind === kind && target.id === node.id) {
            e.stopPropagation();
            completeWire(target);
            return;
          }
        }
        setWireFrom(null);
      }
      e.stopPropagation();
      const nodeKey = workflowNodeKey(kind, node.id);
      if (e.shiftKey) {
        // Shift-click toggles membership and never arms a drag. Seeding from
        // the single selection makes "A selected, shift-click B" yield {A, B}
        // (and shift-clicking the selected node itself deselect it) —
        // desktop-selection semantics.
        const seedKey = singleSelectedKeyRef.current;
        setMultiSelectedKeys((prev) => {
          const base = prev.size === 0 && seedKey != null ? new Set([seedKey]) : prev;
          return workflowToggleNodeKey(base, nodeKey);
        });
        setSelectedAgentId(null);
        setSelectedTriggerId(null);
        setSelectedHumanId(null);
        setSelectedFileUploadId(null);
        return;
      }
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const selected = multiSelectedKeysRef.current;
      let group: Map<string, { kind: CanvasNodeKind; id: string; start: { x: number; y: number } }> | null =
        null;
      if (selected.has(nodeKey)) {
        // Grabbing a member drags the whole selection as one rigid group.
        group = new Map();
        for (const t of triggersRef.current)
          if (selected.has(workflowNodeKey("trigger", t.id)))
            group.set(workflowNodeKey("trigger", t.id), { kind: "trigger", id: t.id, start: { x: t.x, y: t.y } });
        for (const a of agentsRef.current)
          if (selected.has(workflowNodeKey("agent", a.id)))
            group.set(workflowNodeKey("agent", a.id), { kind: "agent", id: a.id, start: { x: a.x, y: a.y } });
        for (const h of humansRef.current)
          if (selected.has(workflowNodeKey("human", h.id)))
            group.set(workflowNodeKey("human", h.id), { kind: "human", id: h.id, start: { x: h.x, y: h.y } });
        for (const f of fileUploadsRef.current)
          if (selected.has(workflowNodeKey("file_upload", f.id)))
            group.set(workflowNodeKey("file_upload", f.id), { kind: "file_upload", id: f.id, start: { x: f.x, y: f.y } });
      } else if (selected.size > 0) {
        // Grabbing a node outside the selection dissolves it (desktop behavior).
        clearMultiSelection();
      }
      nodeDragRef.current = {
        active: true,
        kind,
        id: node.id,
        startClient: { x: e.clientX, y: e.clientY },
        startNode: { x: node.x, y: node.y },
        moved: false,
        historyPushed: false,
        group,
      };
      setDraggingCanvasNode({ kind, id: node.id });
    },
    [clearMultiSelection, completeWire, computeWireDropTarget, screenToWorld, setDraggingCanvasNode, setSelectedAgentId, setSelectedFileUploadId, setSelectedHumanId, setSelectedTriggerId, setWireFrom],
  );

  const onCanvasNodePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const drag = nodeDragRef.current;
      if (!drag.active || !drag.id || !drag.kind) return;
      const w0 = screenToWorld(drag.startClient.x, drag.startClient.y);
      const w1 = screenToWorld(e.clientX, e.clientY);
      if (!w0 || !w1) return;
      const dx = w1.x - w0.x;
      const dy = w1.y - w0.y;
      // Ignore tiny jitter so a click doesn't count as a drag / history entry.
      if (!drag.moved && dx * dx + dy * dy < 4) return;
      if (!drag.historyPushed) {
        pushHistory();
        drag.historyPushed = true;
      }
      drag.moved = true;
      if (drag.group) {
        // Move every member by the same delta; relative layout stays rigid.
        const group = drag.group;
        const kinds = new Set<CanvasNodeKind>();
        for (const m of group.values()) kinds.add(m.kind);
        const moveMembers = <T extends { id: string; x: number; y: number }>(
          memberKind: CanvasNodeKind,
          list: T[],
        ): T[] =>
          list.map((n) => {
            const m = group.get(workflowNodeKey(memberKind, n.id));
            return m ? { ...n, x: m.start.x + dx, y: m.start.y + dy } : n;
          });
        if (kinds.has("trigger"))
          setTriggers((ts) => moveMembers("trigger", ts), { skipHistory: true });
        if (kinds.has("agent"))
          setAgents((list) => moveMembers("agent", list), { skipHistory: true });
        if (kinds.has("human"))
          setHumans((list) => moveMembers("human", list), { skipHistory: true });
        if (kinds.has("file_upload"))
          setFileUploads((list) => moveMembers("file_upload", list), { skipHistory: true });
        return;
      }
      const nx = drag.startNode.x + dx;
      const ny = drag.startNode.y + dy;
      if (drag.kind === "trigger") {
        setTriggers((ts) => ts.map((t) => (t.id === drag.id ? { ...t, x: nx, y: ny } : t)), {
          skipHistory: true,
        });
      } else if (drag.kind === "human") {
        setHumans((list) => list.map((h) => (h.id === drag.id ? { ...h, x: nx, y: ny } : h)), {
          skipHistory: true,
        });
      } else if (drag.kind === "file_upload") {
        setFileUploads((list) => list.map((f) => (f.id === drag.id ? { ...f, x: nx, y: ny } : f)), {
          skipHistory: true,
        });
      } else {
        setAgents((list) => list.map((a) => (a.id === drag.id ? { ...a, x: nx, y: ny } : a)), {
          skipHistory: true,
        });
      }
    },
    [pushHistory, screenToWorld, setAgents, setFileUploads, setHumans, setTriggers],
  );

  const endCanvasNodeDrag = useCallback((e: React.PointerEvent) => {
    const drag = nodeDragRef.current;
    if (!drag.active) return;
    const draggedId = drag.id;
    const draggedKind = drag.kind;
    const didMove = drag.moved;
    const wasGroupDrag = drag.group != null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const startClient = { ...drag.startClient };
    nodeDragRef.current = {
      active: false,
      kind: null,
      id: null,
      startClient: { x: 0, y: 0 },
      startNode: { x: 0, y: 0 },
      moved: false,
      historyPushed: false,
      group: null,
    };
    setDraggingCanvasNode(null);

    const tapDistSq = (e.clientX - startClient.x) ** 2 + (e.clientY - startClient.y) ** 2;
    const isTap = tapDistSq < 8 * 8 && !didMove;
    // A plain tap on a multi-selected node collapses the set to just that node
    // (the single-select blocks below take it from here) — desktop behavior.
    if (isTap) clearMultiSelection();
    if (draggedKind === "agent" && draggedId && isTap) {
      setSelectedAgentId(draggedId);
      setSelectedTriggerId(null);
      setSelectedHumanId(null);
      setSelectedFileUploadId(null);
    }
    if (draggedKind === "trigger" && draggedId && isTap) {
      setSelectedTriggerId(draggedId);
      setSelectedAgentId(null);
      setSelectedHumanId(null);
      setSelectedFileUploadId(null);
    }
    if (draggedKind === "human" && draggedId && isTap) {
      setSelectedHumanId(draggedId);
      setSelectedAgentId(null);
      setSelectedTriggerId(null);
      setSelectedFileUploadId(null);
    }
    if (draggedKind === "file_upload" && draggedId && isTap) {
      setSelectedFileUploadId(draggedId);
      setSelectedAgentId(null);
      setSelectedTriggerId(null);
      setSelectedHumanId(null);
    }
    if (draggedKind && draggedId && isTap) {
      onNodeActivated?.();
    }

    // Clicks must not run collision nudge — auto-layout spacing can be tighter than the
    // collision box, which used to fling nodes on every select. Group drags skip it
    // too: members would nudge against each other and shear the arrangement the
    // user just moved as one piece.
    if (!draggedId || !draggedKind || isTap || !didMove || wasGroupDrag) return;

    // skipHistory: true — the drag itself already pushed one undo entry at
    // drag-start; this nudge is part of the same user action, not a second one.
    if (draggedKind === "trigger") {
      setTriggers((ts) => {
        const t = ts.find((n) => n.id === draggedId);
        if (!t) return ts;
        const occupied = collectOccupiedNodes({ kind: "trigger", id: draggedId });
        const selfSize = collisionSizeOf("trigger", draggedId);
        if (!occupied.some((p) => workflowNodesOverlap(t, p, selfSize, p))) return ts;
        const p = findNonOverlappingWorldPosition({ x: t.x, y: t.y }, occupied, selfSize);
        return ts.map((n) => (n.id === draggedId ? { ...n, x: p.x, y: p.y } : n));
      }, { skipHistory: true });
    } else if (draggedKind === "human") {
      setHumans((list) => {
        const h = list.find((n) => n.id === draggedId);
        if (!h) return list;
        const occupied = collectOccupiedNodes({ kind: "human", id: draggedId });
        const selfSize = collisionSizeOf("human", draggedId);
        if (!occupied.some((p) => workflowNodesOverlap(h, p, selfSize, p))) return list;
        const p = findNonOverlappingWorldPosition({ x: h.x, y: h.y }, occupied, selfSize);
        return list.map((n) => (n.id === draggedId ? { ...n, x: p.x, y: p.y } : n));
      }, { skipHistory: true });
    } else if (draggedKind === "file_upload") {
      setFileUploads((list) => {
        const f = list.find((n) => n.id === draggedId);
        if (!f) return list;
        const occupied = collectOccupiedNodes({ kind: "file_upload", id: draggedId });
        const selfSize = collisionSizeOf("file_upload", draggedId);
        if (!occupied.some((p) => workflowNodesOverlap(f, p, selfSize, p))) return list;
        const p = findNonOverlappingWorldPosition({ x: f.x, y: f.y }, occupied, selfSize);
        return list.map((n) => (n.id === draggedId ? { ...n, x: p.x, y: p.y } : n));
      }, { skipHistory: true });
    } else {
      setAgents((list) => {
        const a = list.find((n) => n.id === draggedId);
        if (!a) return list;
        const occupied = collectOccupiedNodes({ kind: "agent", id: draggedId });
        const selfSize = collisionSizeOf("agent", draggedId);
        if (!occupied.some((p) => workflowNodesOverlap(a, p, selfSize, p))) return list;
        const p = findNonOverlappingWorldPosition({ x: a.x, y: a.y }, occupied, selfSize);
        return list.map((n) => (n.id === draggedId ? { ...n, x: p.x, y: p.y } : n));
      }, { skipHistory: true });
    }
  }, [clearMultiSelection, collectOccupiedNodes, collisionSizeOf, onNodeActivated, setAgents, setDraggingCanvasNode, setFileUploads, setHumans, setSelectedAgentId, setSelectedFileUploadId, setSelectedHumanId, setSelectedTriggerId, setTriggers]);

  /** Palette payload → node at a world point (drop point or viewport center). */
  const createFromPalette = useCallback(
    (payload: PaletteDragPayload, worldX: number, worldY: number) => {
      if (payload.kind === "trigger") {
        appendTriggerAtWorld(worldX, worldY);
      } else if (payload.kind === "human") {
        appendHumanAtWorld(worldX, worldY);
      } else if (payload.kind === "file_upload") {
        appendFileUploadAtWorld(worldX, worldY, payload.download, payload.preset);
      } else if (payload.kind === "condition") {
        appendAgentAtWorld(worldX, worldY, undefined, true);
      } else {
        appendAgentAtWorld(worldX, worldY, {
          agentId: payload.agentId,
          label: payload.label,
        });
      }
    },
    [appendAgentAtWorld, appendFileUploadAtWorld, appendHumanAtWorld, appendTriggerAtWorld],
  );

  /** Palette click / Enter — a11y fallback: add at the center of the visible
   *  canvas, which is the drawer-aware middle, not `clientWidth / 2`. */
  const paletteAddAtCenter = useCallback(
    (payload: PaletteDragPayload) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const strip = canvasStrip(vp.clientWidth);
      const p = viewportCenterWorld(strip.width, vp.clientHeight, cameraRef.current, strip.offsetX);
      createFromPalette(payload, p.x, p.y);
    },
    [canvasStrip, createFromPalette],
  );

  // Imperative handle for the editor route: focus a node (centre + select) and
  // add a trigger. Lets the route aside's overview drive the canvas. (Sits
  // below `paletteAddAtCenter` because it closes over it.)
  useEffect(() => {
    if (!apiRef) return;
    apiRef.current = {
      focusNode: focusWorkflowNode,
      addTrigger: () => {
        if (triggersRef.current.length > 0) return;
        paletteAddAtCenter({ kind: "trigger" });
      },
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, focusWorkflowNode, paletteAddAtCenter]);

  /**
   * Palette pointer drop — only when the pointer is over canvas the viewer can
   * actually see. The viewport now runs under the palette drawer, so a release
   * over the drawer itself has to be rejected: it would drop a node into the
   * strip hidden behind it.
   */
  const paletteDropAt = useCallback(
    (payload: PaletteDragPayload, clientX: number, clientY: number) => {
      const vp = viewportRef.current;
      if (!vp) return false;
      const r = vp.getBoundingClientRect();
      if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) {
        return false;
      }
      const palette = paletteRef.current?.getBoundingClientRect();
      if (
        palette &&
        !paletteCollapsed &&
        clientX >= palette.left &&
        clientX <= palette.right &&
        clientY >= palette.top &&
        clientY <= palette.bottom
      ) {
        return false;
      }
      const p = clientPointToWorld(clientX, clientY, r, cameraRef.current);
      createFromPalette(payload, p.x, p.y);
      return true;
    },
    [createFromPalette, paletteCollapsed],
  );

  const applyCenteredView = useCallback((z: number) => {
    const el = viewportRef.current;
    if (!el || el.clientWidth <= 0 || el.clientHeight <= 0) return;
    const strip = canvasStrip(el.clientWidth);
    const pan = centerPanForZoom(z, strip.width, el.clientHeight);
    const next = { zoom: z, pan: { x: strip.offsetX + pan.x, y: pan.y } };
    cameraRef.current = next;
    // Defer setState out of layout so nested Floating UI flushSync does not warn (React 19).
    queueMicrotask(() => setCamera(next));
  }, [canvasStrip, setCamera]);

  /**
   * Frame the whole graph in the visible strip - the same camera the toolbar's
   * "Fit to view" produces, read off refs so it never churns identity. Returns
   * false when the viewport has no size yet (canvas still hidden, or pre-layout).
   */
  const applyFitView = useCallback(() => {
    const el = viewportRef.current;
    if (!el || el.clientWidth <= 0 || el.clientHeight <= 0) return false;
    const strip = canvasStrip(el.clientWidth);
    const next = fitView(
      [...triggersRef.current, ...agentsRef.current, ...humansRef.current, ...fileUploadsRef.current],
      strip.width,
      el.clientHeight,
      { offsetX: strip.offsetX },
    );
    cameraRef.current = next;
    queueMicrotask(() => setCamera(next));
    return true;
  }, [canvasStrip, setCamera]);

  // Opening a workflow lands on "fit to view": the whole graph framed, instead
  // of zoom-1 on the world center, where a graph laid out away from the origin
  // starts off-screen. An empty graph fits to that same world center at zoom 1.
  // The store survives canvas remounts (post-save, version switch), so seeding
  // would clobber a camera the user already moved - only the host's first-ever
  // canvas mount opts in via `autoCenterOnMount`.
  const cameraSeededRef = useRef(!autoCenterOnMount);
  useLayoutEffect(() => {
    if (cameraSeededRef.current) return;
    // The canvas can mount with no size (Run/Eval deep links keep it mounted
    // but `hidden`), so retry until it is measurable, then stop observing.
    let ro: ResizeObserver | null = null;
    const seed = () => {
      if (cameraSeededRef.current) return;
      if (!applyFitView()) return;
      cameraSeededRef.current = true;
      ro?.disconnect();
    };
    seed();
    const raf = requestAnimationFrame(seed);
    const el = viewportRef.current;
    if (el && !cameraSeededRef.current) {
      ro = new ResizeObserver(seed);
      ro.observe(el);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [applyFitView]);

  /**
   * Re-frame the graph when the current camera shows none of it, and only then.
   *
   * The camera is preserved on purpose across mode flips, remounts and viewport
   * changes, but a preserved camera goes stale as soon as the ground moves under
   * it. Three ways that happens, all of them reported as "the workflow isn't on
   * the screen": the viewport changed size while the canvas was `hidden` (Run
   * mode's console + drawer layout) or while it was visible (window resize,
   * sidebar collapse), or the route remounted the canvas on a save / version
   * switch and reseeded a graph laid out at entirely different world coordinates
   * while deliberately keeping the camera.
   *
   * Rescue only, never an unconditional re-fit: a camera that still shows any of
   * the graph is a camera the user chose, so a deep zoom into one node survives
   * untouched. Returns true when it moved the camera.
   */
  const rescueCameraIfStranded = useCallback(() => {
    const el = viewportRef.current;
    if (!el || el.clientWidth <= 0 || el.clientHeight <= 0) return false;
    // Never snap the view out from under a gesture in progress.
    if (nodeDragRef.current.active || panDragRef.current.active || wireFromRef.current != null) {
      return false;
    }
    const occlusion = canvasOcclusion();
    const stranded = shouldRefitGraph(
      [...triggersRef.current, ...agentsRef.current, ...humansRef.current, ...fileUploadsRef.current],
      cameraRef.current,
      el.clientWidth,
      el.clientHeight,
      occlusion.left,
      occlusion.right,
    );
    if (!stranded) return false;
    return applyFitView();
  }, [applyFitView, canvasOcclusion]);

  /**
   * Canvas became the visible mode. Also backs up the seed effect above: if the
   * canvas's first-ever mount was hidden (a `?mode=run` deep link) and no resize
   * notification arrived, the first switch to Canvas still fits.
   */
  useEffect(() => {
    if (interactionsDisabled) return;
    // The wrapper un-hides in the same commit, so wait one frame for layout
    // before measuring - a just-shown element still reports its hidden size.
    const raf = requestAnimationFrame(() => {
      if (!cameraSeededRef.current) {
        if (applyFitView()) cameraSeededRef.current = true;
        return;
      }
      rescueCameraIfStranded();
    });
    return () => cancelAnimationFrame(raf);
  }, [interactionsDisabled, applyFitView, rescueCameraIfStranded]);

  /**
   * The viewport changed size under a camera fitted to a different one - a window
   * resize, or the app sidebar collapsing. Without this the graph stays stranded
   * until the next mode round-trip, since nothing else remeasures.
   *
   * Coalesced to one check per frame: a window drag emits a burst of
   * notifications, and re-fitting is idempotent once the graph is back on screen,
   * so a continuous resize settles after a single rescue.
   */
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        // Hidden: the visibility effect rescues on the way back in, against the
        // layout the user will actually see.
        if (interactionsDisabledRef.current) return;
        // Not fitted yet - the seed effect owns the first camera.
        if (!cameraSeededRef.current) return;
        rescueCameraIfStranded();
      });
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [rescueCameraIfStranded]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      // In fullscreen, menus, dialogs and toasts portal into this element; they scroll, not zoom.
      if (e.target instanceof Element && e.target.closest(OVERLAY_IN_CANVAS)) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const vx = e.clientX - rect.left;
      const vy = e.clientY - rect.top;
      const cam = cameraRef.current;
      const nextZ = clampZoom(cam.zoom * wheelZoomFactor(e.deltaY, e.ctrlKey));
      const next = zoomAtViewportPoint(nextZ, vx, vy, cam.pan, cam.zoom);
      cameraRef.current = next;
      setCamera(next);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [setCamera]);

  useEffect(() => {
    const onFullscreenChange = () => {
      const el = viewportRef.current;
      const prev = lastFullscreenElementRef.current;
      const current = document.fullscreenElement;
      const active = el != null && current === el;
      setCanvasFullscreen(active);
      const oursStarted = el != null && prev !== el && current === el;
      const oursEnded = el != null && prev === el && current !== el;
      lastFullscreenElementRef.current = current;
      if (oursStarted || oursEnded) {
        requestAnimationFrame(() => {
          applyCenteredView(cameraRef.current.zoom);
        });
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [applyCenteredView]);

  const onCanvasPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (e.shiftKey && wireFromRef.current == null) {
      // Shift-drag on empty canvas draws a marquee instead of panning; the
      // rectangle live-selects every node it touches.
      const p = screenToWorld(e.clientX, e.clientY);
      if (p) {
        marqueeRef.current = { start: p };
        setMarqueeRect({ a: p, b: p });
        // The marquee owns selection now — the single-selected node (if any)
        // either lands inside the rectangle or drops out of the selection.
        setSelectedAgentId(null);
        setSelectedTriggerId(null);
        setSelectedHumanId(null);
        setSelectedFileUploadId(null);
        return;
      }
    }
    panDragRef.current = {
      active: true,
      px: e.clientX,
      py: e.clientY,
      startClientX: e.clientX,
      startClientY: e.clientY,
    };
    setCanvasGrabbing(true);
  }, [screenToWorld, setSelectedAgentId, setSelectedFileUploadId, setSelectedHumanId, setSelectedTriggerId]);

  const onCanvasPointerMove = useCallback((e: React.PointerEvent) => {
    const marquee = marqueeRef.current;
    if (marquee) {
      const p = screenToWorld(e.clientX, e.clientY);
      if (!p) return;
      setMarqueeRect({ a: marquee.start, b: p });
      const keys = workflowNodeKeysInRect(collectWireNodeRects(), marquee.start, p);
      setMultiSelectedKeys((prev) => (workflowNodeKeySetsEqual(prev, keys) ? prev : keys));
      return;
    }
    if (!panDragRef.current.active) return;
    const dx = e.clientX - panDragRef.current.px;
    const dy = e.clientY - panDragRef.current.py;
    panDragRef.current.px = e.clientX;
    panDragRef.current.py = e.clientY;
    setCamera((c) => {
      const next = { ...c, pan: { x: c.pan.x + dx, y: c.pan.y + dy } };
      cameraRef.current = next;
      return next;
    });
  }, [collectWireNodeRects, screenToWorld, setCamera]);

  const stopCanvasPan = useCallback(() => {
    marqueeRef.current = null;
    setMarqueeRect(null);
    panDragRef.current.active = false;
    setCanvasGrabbing(false);
  }, []);

  const endCanvasPan = useCallback(
    (e: React.PointerEvent) => {
      if (marqueeRef.current) {
        // Selection was applied live on every move — release just puts the
        // rectangle away. A shift-tap (no travel) selects nothing new and
        // leaves the existing multi-selection alone.
        try {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        marqueeRef.current = null;
        setMarqueeRect(null);
        return;
      }
      const { active, startClientX, startClientY } = panDragRef.current;
      if (active) {
        const d = Math.hypot(e.clientX - startClientX, e.clientY - startClientY);
        if (d < 6) {
          setSelectedAgentId(null);
          setSelectedTriggerId(null);
          setSelectedHumanId(null);
          setSelectedFileUploadId(null);
          setWireFrom(null);
          clearMultiSelection();
        }
        try {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
      stopCanvasPan();
    },
    [clearMultiSelection, setSelectedAgentId, setSelectedFileUploadId, setSelectedHumanId, setSelectedTriggerId, setWireFrom, stopCanvasPan],
  );

  const zoomInFromUi = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const strip = canvasStrip(el.clientWidth);
    const vx = strip.offsetX + strip.width / 2;
    const vy = el.clientHeight / 2;
    setCamera((cam) => {
      const next = zoomAtViewportPoint(clampZoom(cam.zoom * 1.15), vx, vy, cam.pan, cam.zoom);
      cameraRef.current = next;
      return next;
    });
  }, [canvasStrip, setCamera]);

  const zoomOutFromUi = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const strip = canvasStrip(el.clientWidth);
    const vx = strip.offsetX + strip.width / 2;
    const vy = el.clientHeight / 2;
    setCamera((cam) => {
      const next = zoomAtViewportPoint(clampZoom(cam.zoom / 1.15), vx, vy, cam.pan, cam.zoom);
      cameraRef.current = next;
      return next;
    });
  }, [canvasStrip, setCamera]);

  const fitToViewFromUi = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const nodes = [...triggers, ...agents, ...humans, ...fileUploads].map((n) => ({ x: n.x, y: n.y }));
    const strip = canvasStrip(vp.clientWidth);
    const next = fitView(nodes, strip.width, vp.clientHeight, { offsetX: strip.offsetX });
    cameraRef.current = next;
    setCamera(next);
  }, [triggers, agents, humans, fileUploads, canvasStrip, setCamera]);

  /**
   * "Compact spacing" — normalize the distances of the arrangement the user
   * built (wired nodes pulled close, unrelated ones held apart) and glide into
   * the result so the change stays readable. One undo entry: history is pushed
   * once up front and every tween frame skips it, same as a node drag.
   */
  const runCompactLayout = useCallback(() => {
    if (compactTweenRef.current != null) {
      cancelAnimationFrame(compactTweenRef.current);
      compactTweenRef.current = null;
    }
    const from = { triggers, agents, humans, fileUploads, edges };
    const to = compactLayout(triggers, agents, humans, fileUploads, edges, collisionSizeOf);
    if (layoutsMatch(from, to)) return;
    pushHistory();

    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      setGraph(to, { skipHistory: true });
      return;
    }

    const startedAt = performance.now();
    // Every position set this glide is responsible for: the one it started
    // from, plus each one it has handed to `setGraph`. The guard below accepts
    // any of them, not just the newest, because React commits asynchronously —
    // a frame can still see an earlier write, or the starting layout itself, on
    // screen. That lag is not an outside edit, and aborting on it strands the
    // glide part-way through, which is what happens on a loaded machine.
    const glideWrites = new Set<string>([nodePositionsSignature(from)]);
    const step = () => {
      // Anything else touching the graph mid-glide (a drag, an undo, a dropped
      // node) wins — the glide stops rather than overwriting it every frame.
      const live = {
        triggers: triggersRef.current,
        agents: agentsRef.current,
        humans: humansRef.current,
        fileUploads: fileUploadsRef.current,
      };
      if (!glideWrites.has(nodePositionsSignature(live))) {
        compactTweenRef.current = null;
        return;
      }
      const elapsed = (performance.now() - startedAt) / COMPACT_TWEEN_MS;
      const done = elapsed >= 1;
      const written = done ? to : tweenLayout(from, to, compactTweenEase(elapsed));
      glideWrites.add(nodePositionsSignature(written));
      setGraph(written, { skipHistory: true });
      compactTweenRef.current = done ? null : requestAnimationFrame(step);
    };
    compactTweenRef.current = requestAnimationFrame(step);
  }, [agents, collisionSizeOf, edges, fileUploads, humans, pushHistory, setGraph, triggers]);

  useEffect(
    () => () => {
      if (compactTweenRef.current != null) cancelAnimationFrame(compactTweenRef.current);
    },
    [],
  );

  useEffect(() => {
    const onMove = (ev: PointerEvent) => {
      lastPointerClientRef.current = { x: ev.clientX, y: ev.clientY };
    };
    document.addEventListener("pointermove", onMove);
    return () => document.removeEventListener("pointermove", onMove);
  }, []);

  /** Copy the selected agent/checkpoint node into the internal clipboard. Returns true if a node was copied. */
  const copySelectedNode = useCallback(() => {
    if (selectedAgentId != null) {
      const a = agents.find((x) => x.id === selectedAgentId);
      if (a) {
        nodeClipboardRef.current = { kind: "agent", node: structuredClone(a) };
        return true;
      }
    }
    if (selectedHumanId != null) {
      const h = humans.find((x) => x.id === selectedHumanId);
      if (h) {
        nodeClipboardRef.current = { kind: "human", node: structuredClone(h) };
        return true;
      }
    }
    if (selectedFileUploadId != null) {
      const f = fileUploads.find((x) => x.id === selectedFileUploadId);
      if (f) {
        nodeClipboardRef.current = { kind: "file_upload", node: structuredClone(f) };
        return true;
      }
    }
    return false;
  }, [selectedAgentId, selectedFileUploadId, selectedHumanId, agents, fileUploads, humans]);

  /** Paste the clipboard node at the cursor (fallback: offset from the source). Returns true if a node was pasted. */
  const pasteClipboardNode = useCallback(() => {
    const clip = nodeClipboardRef.current;
    if (!clip) return false;
    const lp = lastPointerClientRef.current;
    const world = lp ? screenToWorld(lp.x, lp.y) : null;
    const baseX = world?.x ?? clip.node.x + WORKFLOW_NODE_PASTE_OFFSET;
    const baseY = world?.y ?? clip.node.y + WORKFLOW_NODE_PASTE_OFFSET;
    const newId = crypto.randomUUID();
    if (clip.kind === "agent") {
      const src = clip.node;
      setAgents((list) => {
        const p = findNonOverlappingWorldPosition(
          { x: baseX, y: baseY },
          collectOccupiedNodes(),
          WORKFLOW_NODE_DEFAULT_SIZE,
        );
        return [...list, { ...structuredClone(src), id: newId, x: p.x, y: p.y }];
      });
      setSelectedAgentId(newId);
      setSelectedTriggerId(null);
      setSelectedHumanId(null);
      setSelectedFileUploadId(null);
    } else if (clip.kind === "file_upload") {
      const src = clip.node;
      setFileUploads((list) => {
        const p = findNonOverlappingWorldPosition(
          { x: baseX, y: baseY },
          collectOccupiedNodes(),
          WORKFLOW_NODE_DEFAULT_SIZE,
        );
        return [...list, { ...structuredClone(src), id: newId, x: p.x, y: p.y }];
      });
      setSelectedFileUploadId(newId);
      setSelectedAgentId(null);
      setSelectedTriggerId(null);
      setSelectedHumanId(null);
    } else {
      const src = clip.node;
      setHumans((list) => {
        const p = findNonOverlappingWorldPosition(
          { x: baseX, y: baseY },
          collectOccupiedNodes(),
          WORKFLOW_NODE_DEFAULT_SIZE,
        );
        return [...list, { ...structuredClone(src), id: newId, x: p.x, y: p.y }];
      });
      setSelectedHumanId(newId);
      setSelectedAgentId(null);
      setSelectedTriggerId(null);
      setSelectedFileUploadId(null);
    }
    return true;
  }, [screenToWorld, setAgents, setSelectedAgentId, setSelectedTriggerId, setSelectedFileUploadId, setSelectedHumanId, collectOccupiedNodes, setFileUploads, setHumans]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (interactionsDisabledRef.current) return;
      const t = ev.target as HTMLElement | null;
      if (t) {
        const tag = t.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || t.isContentEditable) return;
        // A key aimed at a dialog/menu/listbox above the editor (Backspace on a
        // dialog's button, Cmd+Z in a menu) is not a canvas shortcut.
        if (t.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
      }
      if (ev.key === "Delete" || ev.key === "Backspace") {
        if (multiSelectedKeysRef.current.size > 0) {
          ev.preventDefault();
          removeMultiSelectedNodes();
          return;
        }
        // No set: the key acts on the single-selected node, mirroring the
        // Delete in its node menu.
        if (removeSelectedNode()) ev.preventDefault();
        return;
      }
      const mod = ev.metaKey || ev.ctrlKey;
      if (!mod) return;
      const key = ev.key.toLowerCase();
      if (key === "z" && !ev.shiftKey) {
        ev.preventDefault();
        undo();
        return;
      }
      if ((key === "z" && ev.shiftKey) || key === "y") {
        ev.preventDefault();
        redo();
        return;
      }
      if (key === "c") {
        if (copySelectedNode()) ev.preventDefault();
        return;
      }
      if (key === "v") {
        if (pasteClipboardNode()) ev.preventDefault();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [undo, redo, copySelectedNode, pasteClipboardNode, removeMultiSelectedNodes, removeSelectedNode]);

  const toggleCanvasFullscreen = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      void document.exitFullscreen?.().catch(() => {});
    } else {
      void el.requestFullscreen?.().catch(() => {});
    }
  }, []);

  const worldBackgroundStyle = {
    // Theme tokens, not literals: in dark mode a hardcoded white world would
    // stay a blinding light field while every panel around it flips dark.
    backgroundColor: "var(--bg-primary)",
    backgroundImage:
      "radial-gradient(circle, color-mix(in srgb, var(--text-disabled) 28%, transparent) 1px, transparent 1px)",
    backgroundSize: `${CANVAS_DOT_GRID_PX}px ${CANVAS_DOT_GRID_PX}px`,
    backgroundPosition: "0 0",
  } as const;

  // Connection ports are hidden until the user selects a node. Selecting any
  // node (or holding an in-progress wire) reveals the four ports on EVERY node
  // so the selected node has visible connection targets to drag to.
  const nodePortsVisible =
    selectedTriggerId != null ||
    selectedAgentId != null ||
    selectedHumanId != null ||
    selectedFileUploadId != null ||
    wireFrom != null;

  // Neither canvas wrapper clips: the drawer overlays need to cast their shadow
  // and slide past the canvas card's edges. Only the viewport clips, which it
  // must - it is what bounds the 40 000px world. Travel stays inside the editor's
  // content wrapper (`api.workflow-editor.tsx`), which keeps it off the app
  // sidebar.
  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col self-stretch rounded-[12px]">
        {/* The palette is an overlay, not a column: taking width from the canvas
            would slide the viewport's left edge on every toggle and jump the
            whole graph sideways. `relative` here is the containing block it
            anchors to; it stays first in the DOM for tab order and paints above
            the viewport on its own z-index. */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-row items-stretch rounded-[12px]">
          <WorkflowPaletteSidebar
            agents={libraryOptions}
            canvasAgentIds={canvasAgentIds}
            agentMenu={agentPanelMenu}
            toolAgents={toolAgents ?? []}
            hasTrigger={triggers.length > 0}
            onAddAtCenter={paletteAddAtCenter}
            onDropItem={paletteDropAt}
            collapsed={paletteCollapsed}
            onCollapsedChange={setPaletteCollapsed}
            asideRef={paletteRef}
          />
          <div
            ref={viewportRef}
            className="relative isolate min-h-0 min-w-0 flex-1 touch-none overflow-hidden rounded-[12px] shadow-bevel-soft select-none"
            aria-label={t("workflow.canvasAriaLabel", "Workflow canvas - drag to pan, scroll to zoom")}
          >
            <div
              className="absolute left-0 top-0 z-0 will-change-transform"
              style={{
                width: CANVAS_WORLD_PX,
                height: CANVAS_WORLD_PX,
                transform: `translate(${camera.pan.x}px, ${camera.pan.y}px) scale(${camera.zoom})`,
                transformOrigin: "0 0",
              }}
            >
              <div
                className={`absolute inset-0 z-0 ${marqueeRect ? "cursor-crosshair" : canvasGrabbing ? "cursor-grabbing" : "cursor-grab"}`}
                style={worldBackgroundStyle}
                onPointerDown={onCanvasPointerDown}
                onPointerMove={onCanvasPointerMove}
                onPointerUp={endCanvasPan}
                onPointerCancel={endCanvasPan}
                onLostPointerCapture={stopCanvasPan}
              />
              <svg
                className="pointer-events-none absolute inset-0 z-[1]"
                width={CANVAS_WORLD_PX}
                height={CANVAS_WORLD_PX}
                aria-hidden
              >
                <defs>
                  <marker
                    id="workflow-edge-arrowhead"
                    viewBox="0 0 10 10"
                    markerWidth="10"
                    markerHeight="10"
                    refX="10"
                    refY="5"
                    orient="auto"
                    markerUnits="userSpaceOnUse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 Z" fill="var(--text-disabled)" />
                  </marker>
                  <marker
                    id="workflow-edge-arrowhead-hover"
                    viewBox="0 0 10 10"
                    markerWidth="10"
                    markerHeight="10"
                    refX="10"
                    refY="5"
                    orient="auto"
                    markerUnits="userSpaceOnUse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 Z" fill="var(--accent-orange)" />
                  </marker>
                  <marker
                    id="workflow-edge-arrowhead-draft"
                    viewBox="0 0 10 10"
                    markerWidth="10"
                    markerHeight="10"
                    refX="10"
                    refY="5"
                    orient="auto"
                    markerUnits="userSpaceOnUse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 Z" fill="var(--accent-orange)" />
                  </marker>
                </defs>
                {edges.map((edge) => {
                  const geo = workflowEdgeRoutedGeometry(
                    edge.fromKind,
                    edge.fromId,
                    edge.toKind,
                    edge.toId,
                    triggers,
                    agents,
                    humans,
                    fileUploads,
                    { fromSide: edge.fromSide, toSide: edge.toSide },
                    collisionSizeOf,
                  );
                  if (!geo) return null;
                  const { d, mid } = geo;
                  return (
                    <g key={edge.id} className="pointer-events-auto group/edge">
                      {/* Wide invisible hit target so the thin stroke is easy to hover */}
                      <path d={d} fill="none" stroke="transparent" strokeWidth={16} strokeLinecap="round" />
                      <path
                        d={d}
                        fill="none"
                        stroke="var(--text-disabled)"
                        strokeWidth={1.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        markerEnd="url(#workflow-edge-arrowhead)"
                        pointerEvents="none"
                        className="transition-opacity duration-base ease-out group-hover/edge:opacity-0"
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke="var(--accent-orange)"
                        strokeWidth={1.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        markerEnd="url(#workflow-edge-arrowhead-hover)"
                        pointerEvents="none"
                        className="opacity-0 transition-opacity duration-base ease-out group-hover/edge:opacity-100"
                      />
                      {edge.label?.trim() ? (
                        <text
                          x={mid.x}
                          y={mid.y - 16}
                          textAnchor="middle"
                          pointerEvents="none"
                          className="fill-[var(--text-secondary)] text-[11px] font-medium"
                          stroke="var(--bg-primary)"
                          strokeWidth={4}
                          paintOrder="stroke"
                        >
                          {edge.label.trim()}
                        </text>
                      ) : null}
                      <g
                        transform={`translate(${mid.x}, ${mid.y})`}
                        className="opacity-0 focus-within:opacity-100 group-hover/edge:opacity-100"
                      >
                        <circle
                          r={11}
                          fill="var(--bg-secondary)"
                          stroke="var(--border-default)"
                          strokeWidth={1}
                          className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-blue)]"
                          role="button"
                          tabIndex={0}
                          aria-label={t("workflow.disconnectLink", "Disconnect link")}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            removeEdge(edge.id);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              e.stopPropagation();
                              removeEdge(edge.id);
                            }
                          }}
                        >
                          <title>{t("workflow.disconnect", "Disconnect")}</title>
                        </circle>
                        <path
                          d="M -3.5 -3.5 L 3.5 3.5 M 3.5 -3.5 L -3.5 3.5"
                          fill="none"
                          stroke="var(--text-secondary)"
                          strokeWidth={1.75}
                          strokeLinecap="round"
                          pointerEvents="none"
                        />
                      </g>
                    </g>
                  );
                })}
                {wireFrom ? (() => {
                  // Hovering a valid drop target locks the preview onto its
                  // port (and drops the dash) so release-to-connect is visible.
                  const snapped = wireTarget
                    ? workflowDraftSnappedPath(wireFrom, wireTarget, triggers, agents, humans, fileUploads, collisionSizeOf)
                    : null;
                  const d =
                    snapped ??
                    (wireFrom.mode === "downstream"
                      ? workflowDraftRoutedPath(
                          wireFrom.fromKind,
                          wireFrom.fromId,
                          wireFrom.fromSide,
                          wireCursor.x,
                          wireCursor.y,
                          triggers,
                          agents,
                          humans,
                          fileUploads,
                          collisionSizeOf,
                        )
                      : workflowDraftUpstreamRoutedPath(
                          wireFrom.toKind,
                          wireFrom.toId,
                          wireFrom.toSide,
                          wireCursor.x,
                          wireCursor.y,
                          triggers,
                          agents,
                          humans,
                          fileUploads,
                          collisionSizeOf,
                        ));
                  if (!d) return null;
                  return (
                    <path
                      d={d}
                      fill="none"
                      stroke="var(--accent-orange)"
                      strokeWidth={1.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={snapped ? undefined : "6 4"}
                      markerEnd="url(#workflow-edge-arrowhead-draft)"
                    />
                  );
                })() : null}
              </svg>
              <div className="pointer-events-none absolute inset-0 z-[2]">
                {triggers.map((t) => (
                  <WorkflowCanvasNodeShell
                    key={`trigger-${t.id}`}
                    nodeKey={workflowNodeKey("trigger", t.id)}
                    onCollisionSize={onCollisionSize}
                    isDragging={draggingCanvasNode?.kind === "trigger" && draggingCanvasNode.id === t.id}
                    style={{ left: t.x, top: t.y, transform: "translate(-50%, -50%)" }}
                    onNodePointerDown={(e) => onCanvasNodePointerDown(e, "trigger", t)}
                    onNodePointerMove={onCanvasNodePointerMove}
                    onNodePointerUp={endCanvasNodeDrag}
                    onNodePointerCancel={endCanvasNodeDrag}
                    onNodeLostPointerCapture={endCanvasNodeDrag}
                    outputActive={wireFrom?.mode === "downstream" && wireFrom.fromKind === "trigger" && wireFrom.fromId === t.id}
                    inputActive={wireFrom?.mode === "upstream" && wireFrom.toKind === "trigger" && wireFrom.toId === t.id}
                    portsVisible={nodePortsVisible}
                    snapPortSide={wireTarget?.kind === "trigger" && wireTarget.id === t.id ? wireTarget.side : null}
                    onOutputPortPointerDown={onWorkflowOutputPortPointerDown("trigger", t.id)}
                    onInputPortPointerDown={onWorkflowInputPortPointerDown("trigger", t.id)}
                  >
                    <WorkflowTriggerNode
                      isSelected={selectedTriggerId === t.id || multiSelectedKeys.has(workflowNodeKey("trigger", t.id))}
                      trigger={t}
                      canvasTriggerTestRun={triggerCanvasTestRunById[t.id] ?? null}
                      canvasTestRunClock={agentTestRunUiTick}
                      runStep={stepForCanvasNode(executionSteps, t.id)}
                      runExecutions={executionsForCanvasNode(executionsByNode, t.id)}
                      expanded={expandedNodeKeys.has(workflowNodeKey("trigger", t.id))}
                      onExpandedChange={(next) =>
                        setNodeExpanded(workflowNodeKey("trigger", t.id), next)
                      }
                      onDuplicate={() => duplicateTrigger(t.id)}
                      onDelete={() => removeTrigger(t.id)}
                    />
                  </WorkflowCanvasNodeShell>
                ))}
                {agents.map((a) => (
                  <WorkflowCanvasNodeShell
                    key={`agent-${a.id}`}
                    nodeKey={workflowNodeKey("agent", a.id)}
                    onCollisionSize={onCollisionSize}
                    isDragging={draggingCanvasNode?.kind === "agent" && draggingCanvasNode.id === a.id}
                    unreachable={unreachableAgentIds.has(a.id)}
                    style={{ left: a.x, top: a.y, transform: "translate(-50%, -50%)" }}
                    onNodePointerDown={(e) => onCanvasNodePointerDown(e, "agent", a)}
                    onNodePointerMove={onCanvasNodePointerMove}
                    onNodePointerUp={endCanvasNodeDrag}
                    onNodePointerCancel={endCanvasNodeDrag}
                    onNodeLostPointerCapture={endCanvasNodeDrag}
                    outputActive={wireFrom?.mode === "downstream" && wireFrom.fromKind === "agent" && wireFrom.fromId === a.id}
                    inputActive={wireFrom?.mode === "upstream" && wireFrom.toKind === "agent" && wireFrom.toId === a.id}
                    portsVisible={nodePortsVisible}
                    snapPortSide={wireTarget?.kind === "agent" && wireTarget.id === a.id ? wireTarget.side : null}
                    onOutputPortPointerDown={onWorkflowOutputPortPointerDown("agent", a.id)}
                    onInputPortPointerDown={onWorkflowInputPortPointerDown("agent", a.id)}
                  >
                    <WorkflowAgentNode
                      isSelected={selectedAgentId === a.id || multiSelectedKeys.has(workflowNodeKey("agent", a.id))}
                      assigned={a.assigned}
                      libraryName={a.libraryName}
                      definitions={a.definitions}
                      promptOverride={a.promptOverride}
                      nodeInput={a.input}
                      variables={a.variables}
                      requiredInfo={a.requiredInfo}
                      searchesDataroom={agentSearchesDataroom(a, toolAgentInfoById)}
                      outputFormat={a.outputFormat}
                      enabledToolIds={a.enabledToolIds}
                      mergeStrategy={a.mergeStrategy}
                      onFailure={a.onFailure}
                      model={
                        a.agentId != null
                          ? libraryOptions.find((o) => o.id === a.agentId)?.model ??
                            null
                          : null
                      }
                      toolCount={
                        a.agentId != null
                          ? (() => {
                              const ta = toolAgentInfoById.get(a.agentId)?.toolAgent;
                              return ta ? toolAgentConnectableToolCount(ta, connectedProviderSet) : null;
                            })()
                          : null
                      }
                      integration={
                        a.agentId != null
                          ? (() => {
                              const info = toolAgentInfoById.get(a.agentId);
                              return info ? { iconSlug: info.iconSlug, bundle: info.bundle } : null;
                            })()
                          : null
                      }
                      libraryVisual={(() => {
                        const opt =
                          (a.agentId != null ? libraryOptions.find((o) => o.id === a.agentId) : undefined) ??
                          (a.libraryName ? libraryOptions.find((o) => o.label === a.libraryName) : undefined);
                        return opt ? { Icon: opt.Icon, color: opt.iconColor } : null;
                      })()}
                      canvasAgentTestRun={agentCanvasTestRunById[a.id] ?? null}
                      canvasTestRunClock={agentTestRunUiTick}
                      runStep={stepForCanvasNode(executionSteps, a.id)}
                      runExecutions={executionsForCanvasNode(executionsByNode, a.id)}
                      agentNumber={agentNumberById[a.id]}
                      // Only the editor loader resolves versions, and only behind workflow-agent-panel-menu.
                      version={
                        a.agentId != null ? (libraryOptions.find((o) => o.id === a.agentId)?.versionTitle ?? null) : null
                      }
                      modelLogo={agentPanelMenu}
                      expanded={expandedNodeKeys.has(workflowNodeKey("agent", a.id))}
                      onExpandedChange={(next) =>
                        setNodeExpanded(workflowNodeKey("agent", a.id), next)
                      }
                      onDuplicate={() => duplicateAgent(a.id)}
                      onDelete={() => removeAgent(a.id)}
                    />                  </WorkflowCanvasNodeShell>
                ))}
                {humans.map((h) => (
                  <WorkflowCanvasNodeShell
                    key={`human-${h.id}`}
                    nodeKey={workflowNodeKey("human", h.id)}
                    onCollisionSize={onCollisionSize}
                    isDragging={draggingCanvasNode?.kind === "human" && draggingCanvasNode.id === h.id}
                    unreachable={unreachableHumanIds.has(h.id)}
                    style={{ left: h.x, top: h.y, transform: "translate(-50%, -50%)" }}
                    onNodePointerDown={(e) => onCanvasNodePointerDown(e, "human", h)}
                    onNodePointerMove={onCanvasNodePointerMove}
                    onNodePointerUp={endCanvasNodeDrag}
                    onNodePointerCancel={endCanvasNodeDrag}
                    onNodeLostPointerCapture={endCanvasNodeDrag}
                    outputActive={wireFrom?.mode === "downstream" && wireFrom.fromKind === "human" && wireFrom.fromId === h.id}
                    inputActive={wireFrom?.mode === "upstream" && wireFrom.toKind === "human" && wireFrom.toId === h.id}
                    portsVisible={nodePortsVisible}
                    snapPortSide={wireTarget?.kind === "human" && wireTarget.id === h.id ? wireTarget.side : null}
                    onOutputPortPointerDown={onWorkflowOutputPortPointerDown("human", h.id)}
                    onInputPortPointerDown={onWorkflowInputPortPointerDown("human", h.id)}
                  >
                    <WorkflowHumanNode
                      isSelected={selectedHumanId === h.id || multiSelectedKeys.has(workflowNodeKey("human", h.id))}
                      prompt={h.prompt}
                      mergeStrategy={h.mergeStrategy}
                      onFailure={h.onFailure}
                      canvasTestRun={humanCanvasTestRunById[h.id] ?? null}
                      runStep={stepForCanvasNode(executionSteps, h.id)}
                      runExecutions={executionsForCanvasNode(executionsByNode, h.id)}
                      expanded={expandedNodeKeys.has(workflowNodeKey("human", h.id))}
                      onExpandedChange={(next) =>
                        setNodeExpanded(workflowNodeKey("human", h.id), next)
                      }
                      onDuplicate={() => duplicateHuman(h.id)}
                      onDelete={() => removeHuman(h.id)}
                    />
                  </WorkflowCanvasNodeShell>
                ))}
                {fileUploads.map((f) => (
                  <WorkflowCanvasNodeShell
                    key={`file_upload-${f.id}`}
                    nodeKey={workflowNodeKey("file_upload", f.id)}
                    onCollisionSize={onCollisionSize}
                    isDragging={draggingCanvasNode?.kind === "file_upload" && draggingCanvasNode.id === f.id}
                    unreachable={unreachableFileUploadIds.has(f.id)}
                    style={{ left: f.x, top: f.y, transform: "translate(-50%, -50%)" }}
                    onNodePointerDown={(e) => onCanvasNodePointerDown(e, "file_upload", f)}
                    onNodePointerMove={onCanvasNodePointerMove}
                    onNodePointerUp={endCanvasNodeDrag}
                    onNodePointerCancel={endCanvasNodeDrag}
                    onNodeLostPointerCapture={endCanvasNodeDrag}
                    outputActive={wireFrom?.mode === "downstream" && wireFrom.fromKind === "file_upload" && wireFrom.fromId === f.id}
                    inputActive={wireFrom?.mode === "upstream" && wireFrom.toKind === "file_upload" && wireFrom.toId === f.id}
                    portsVisible={nodePortsVisible}
                    snapPortSide={wireTarget?.kind === "file_upload" && wireTarget.id === f.id ? wireTarget.side : null}
                    onOutputPortPointerDown={onWorkflowOutputPortPointerDown("file_upload", f.id)}
                    onInputPortPointerDown={onWorkflowInputPortPointerDown("file_upload", f.id)}
                  >
                    <WorkflowFileUploadNode
                      isSelected={selectedFileUploadId === f.id || multiSelectedKeys.has(workflowNodeKey("file_upload", f.id))}
                      download={f.download}
                      preset={f.preset}
                      presetLocation={fileUploadPresetLocation(f)}
                      prompt={f.prompt}
                      mergeStrategy={f.mergeStrategy}
                      onFailure={f.onFailure}
                      canvasTestRun={fileUploadCanvasTestRunById[f.id] ?? null}
                      runStep={stepForCanvasNode(executionSteps, f.id)}
                      runExecutions={executionsForCanvasNode(executionsByNode, f.id)}
                      expanded={expandedNodeKeys.has(workflowNodeKey("file_upload", f.id))}
                      onExpandedChange={(next) =>
                        setNodeExpanded(workflowNodeKey("file_upload", f.id), next)
                      }
                      onDuplicate={() => duplicateFileUpload(f.id)}
                      onDelete={() => removeFileUpload(f.id)}
                    />
                  </WorkflowCanvasNodeShell>
                ))}
              </div>
              {marqueeRect ? (
                <div
                  aria-hidden
                  data-workflow-marquee
                  className="pointer-events-none absolute z-[3] rounded-[2px]"
                  style={{
                    left: Math.min(marqueeRect.a.x, marqueeRect.b.x),
                    top: Math.min(marqueeRect.a.y, marqueeRect.b.y),
                    width: Math.abs(marqueeRect.b.x - marqueeRect.a.x),
                    height: Math.abs(marqueeRect.b.y - marqueeRect.a.y),
                    // The world layer is scaled, so counter-scale the hairline
                    // to keep it ~1px on screen at any zoom.
                    border: `${Math.max(1 / camera.zoom, 0.5)}px solid var(--accent-blue)`,
                    background: "color-mix(in srgb, var(--accent-blue) 8%, transparent)",
                  }}
                />
              ) : null}
            </div>

            <div className="pointer-events-none absolute inset-0 z-10">
              {/* Rides the palette drawer instead of hiding under it — the column
                  keeps its 4px inset from whatever edge the canvas starts at.
                  Offset as a transform, not `left`, so it composites on the GPU
                  alongside the drawer's own slide instead of relaying out. */}
              <div
                className="pointer-events-auto absolute left-1 flex flex-col gap-2 transition-transform ease-out duration-slow motion-reduce:transition-none"
                style={{ top: 4, transform: `translateX(${leftOcclusionPx}px)` }}
              >
                {paletteCollapsed ? (
                  <CanvasIconButton
                    label={t("workflow.expandPalette", "Expand palette")}
                    onClick={() => setPaletteCollapsed(false)}
                  >
                    <ChevronsRight className="size-5" strokeWidth={2} aria-hidden />
                  </CanvasIconButton>
                ) : null}
                <CanvasIconButton
                  label={canvasFullscreen ? t("workflow.exitFullscreen", "Exit fullscreen") : t("workflow.fullscreen", "Fullscreen")}
                  onClick={toggleCanvasFullscreen}
                >
                  {canvasFullscreen ? (
                    <Minimize2 className="size-5" strokeWidth={2} aria-hidden />
                  ) : (
                    <Scan className="size-5" strokeWidth={2} aria-hidden />
                  )}
                </CanvasIconButton>
                <CanvasIconButton label={t("workflow.zoomIn", "Zoom in")} onClick={zoomInFromUi}>
                  <ZoomIn className="size-5" strokeWidth={2} aria-hidden />
                </CanvasIconButton>
                <CanvasIconButton label={t("workflow.zoomOut", "Zoom out")} onClick={zoomOutFromUi}>
                  <ZoomOut className="size-5" strokeWidth={2} aria-hidden />
                </CanvasIconButton>
                <CanvasIconButton label={t("workflow.fitToView", "Fit to view")} onClick={fitToViewFromUi}>
                  <Fullscreen className="size-5" strokeWidth={2} aria-hidden />
                </CanvasIconButton>
                <WorkflowExpandAllNodesButton
                  allExpanded={allNodesExpanded}
                  disabled={allNodeKeys.length === 0}
                  onToggle={toggleAllNodesExpanded}
                />
                <CanvasIconButton label={t("workflow.undo", "Undo")} disabled={!canUndo} onClick={undo}>
                  <Undo2 className="size-5" strokeWidth={2} aria-hidden />
                </CanvasIconButton>
                <CanvasIconButton label={t("workflow.redo", "Redo")} disabled={!canRedo} onClick={redo}>
                  <Redo2 className="size-5" strokeWidth={2} aria-hidden />
                </CanvasIconButton>
                <CanvasIconButton
                  label={t("workflow.compactSpacing", "Compact spacing")}
                  disabled={allNodeKeys.length < 2}
                  onClick={runCompactLayout}
                >
                  <Shrink className="size-5" strokeWidth={2} aria-hidden />
                </CanvasIconButton>
              </div>
            </div>

            {/* Check pill + verdict stack bottom-center of the viewport, verdict
                directly above the pill so the result lands next to the button
                that asked for it. Deliberately centred on the full canvas rather
                than on the strip between the drawers: the dock is a fixed
                landmark, and re-centring it on every palette/panel toggle made
                it slide out from under the cursor mid-click. */}
            {checkDock != null || checkMessages != null ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3">
                <div className="pointer-events-auto flex min-w-0 flex-col items-center gap-2">
                  {checkMessages}
                  {checkDock}
                </div>
              </div>
            ) : null}

            {/* No run controls here by design: the canvas never starts or
                stops a run, it only reflects one. Running lives in Run mode,
                which can show what a run is actually doing. */}
          </div>

          <WorkflowCanvasMinimap
            triggers={triggers}
            agents={agents}
            humans={humans}
            fileUploads={fileUploads}
            camera={camera}
            viewportSize={viewportSize}
            unreachableAgentIds={unreachableAgentIds}
            unreachableHumanIds={unreachableHumanIds}
            unreachableFileUploadIds={unreachableFileUploadIds}
            onPanChange={(pan) => setCamera((c) => ({ ...c, pan }))}
            className="pointer-events-auto absolute bottom-3 right-3 z-30 overflow-hidden rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)]/95 shadow-elevation-1 backdrop-blur-[2px]"
          />

        </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// WorkflowGraphView — presentational read-only DAG (published view + history).
// Renders the same nodes/edges/run-overlay as the editor, but mounts no edit
// machinery (no palette, drag, ports, delete). Camera is self-managed.
// ─────────────────────────────────────────────────────────────────────────────

const GRAPH_VIEW_ZOOM_MIN = 0.35;
const GRAPH_VIEW_ZOOM_MAX = 1.75;

/** Stable default so omitting the prop can't re-fire effects that list
 *  `fileUploads` in their deps — an inline `[]` is a new identity per render,
 *  and the run-chrome sync effect below sets state unconditionally. */
const GRAPH_VIEW_NO_FILE_UPLOADS: CanvasFileUpload[] = [];

export function WorkflowGraphView({
  triggers: triggersProp,
  agents: agentsProp,
  humans: humansProp,
  fileUploads: fileUploadsProp = GRAPH_VIEW_NO_FILE_UPLOADS,
  edges: edgesProp,
  compactSpacing = false,
  agentOptions,
  toolAgents,
  connectedProviders = null,
  executionSteps = null,
  showRunPayloads = true,
  nodeOverlays = null,
  edgeOverlays = null,
  iterationBadges = null,
  checkpointApproval = null,
  selected = null,
  onSelectNode,
  className,
  onRun,
  runDisabled,
  running,
  onStop,
  stopDisabled,
  stopping,
  onExpandPanel,
  expandPanelLabel,
  rightOcclusionPx = 0,
}: {
  triggers: CanvasTrigger[];
  agents: CanvasAgent[];
  humans: CanvasHuman[];
  fileUploads?: CanvasFileUpload[];
  edges: WorkflowEdge[];
  /**
   * Normalize spacing for display instead of drawing the stored positions.
   *
   * Run mode needs this because placement and drag collision only guarantee
   * separation at the COLLAPSED node size: a diagonally-placed pair can sit
   * closer than a node is wide and still look clear, until the cards expand with
   * run payloads and the vertical gap that was saving them closes. Compacting
   * against the MEASURED sizes keeps expanded cards apart at any height.
   *
   * Display-only - the compacted positions are never written back to the
   * definition, and compaction always runs from the stored positions rather than
   * from its own previous output, so it cannot drift.
   */
  compactSpacing?: boolean;
  agentOptions?: AgentPickerOption[];
  toolAgents?: ToolAgent[];
  /** Connected tool providers, so tool counts match the editor (which excludes
   *  disconnected providers' actions). Omit/null = count everything. */
  connectedProviders?: string[] | null;
  executionSteps?: RunStepDetail[] | null;
  /** False renders "Payloads hidden" in place of the run I/O on every node
   *  card - the same redaction rule the run inspector already applies. */
  showRunPayloads?: boolean;
  /** Run-mode execution overlays - when set they supersede the canvasTestRun
   *  chrome derived from `executionSteps`. Omit for exact current behavior. */
  nodeOverlays?: ReadonlyMap<string, RunNodeOverlay> | null;
  edgeOverlays?: ReadonlyMap<string, RunEdgeOverlay> | null;
  /** Distinct loop-iteration counts per node - "xN" chip when > 1. */
  iterationBadges?: ReadonlyMap<string, number> | null;
  /** Decide the waiting checkpoint from its own node. The host owns the
   *  mutation; the node only offers Approve / Reject without a comment. */
  checkpointApproval?: {
    nodeId: string;
    canDecide: boolean;
    busy: boolean;
    onDecide: (decision: "approved" | "rejected") => void;
    /** Set when the input must be reviewed first; replaces Approve and Reject. */
    onReview?: () => void;
  } | null;
  selected?: { kind: CanvasNodeKind; id: string } | null;
  onSelectNode?: (kind: CanvasNodeKind, id: string) => void;
  className?: string;
  /** Manual run/stop toolbar floating in the canvas — omit both to hide it. */
  onRun?: () => void;
  runDisabled?: boolean;
  running?: boolean;
  onStop?: () => void;
  stopDisabled?: boolean;
  stopping?: boolean;
  /** Reopen a host panel the viewer collapsed (e.g. the published spine);
   *  omit to leave the button out entirely. */
  onExpandPanel?: () => void;
  expandPanelLabel?: string;
  /** Width of the host's right-hand overlay drawer. Run mode opens that drawer
   *  by default, so without this the initial fit centers the whole graph
   *  underneath it. 0 when the drawer is closed. */
  rightOcclusionPx?: number;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation("common");
  const [viewportSize, setViewportSize] = useState({ w: 0, h: 0 });
  const [camera, setCamera] = useState<CanvasCamera>({ pan: { x: 0, y: 0 }, zoom: 1 });
  const fittedRef = useRef(false);
  const collisionSizes = useRef(new Map<string, WorkflowNodeCollisionSize>());
  // Bumped whenever a node reports a new measured size. Compaction reads sizes
  // out of the ref, so this is what tells the memo below to recompute.
  const [sizeTick, forceTick] = useState(0);
  const collisionSizeOf = useCallback(
    (kind: CanvasNodeKind, id: string): WorkflowNodeCollisionSize =>
      collisionSizes.current.get(workflowNodeKey(kind, id)) ?? WORKFLOW_NODE_DEFAULT_SIZE,
    [],
  );

  /**
   * Display positions. With `compactSpacing` the stored arrangement is kept but
   * its distances are normalized against the CURRENT measured node sizes, so a
   * card that grows with run payloads pushes its neighbours away instead of
   * landing on top of them.
   *
   * Always compacted from `*Prop` (the stored positions), never from the previous
   * compacted result - feeding the output back in would let the graph creep
   * outward a little on every measurement tick.
   */
  const compacted = useMemo(
    () =>
      compactSpacing
        ? compactLayout(
            triggersProp,
            agentsProp,
            humansProp,
            fileUploadsProp,
            edgesProp,
            collisionSizeOf,
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sizeTick stands in for the measured sizes read out of collisionSizes.current
    [
      compactSpacing,
      triggersProp,
      agentsProp,
      humansProp,
      fileUploadsProp,
      edgesProp,
      collisionSizeOf,
      sizeTick,
    ],
  );
  const triggers = compacted?.triggers ?? triggersProp;
  const agents = compacted?.agents ?? agentsProp;
  const humans = compacted?.humans ?? humansProp;
  const fileUploads = compacted?.fileUploads ?? fileUploadsProp;
  const edges = compacted?.edges ?? edgesProp;

  // Live run chrome (running/completed border + elapsed timer) — same derivation
  // as WorkflowCanvas's SSE sync effect, but driven off `executionSteps` since
  // this read-only view has no engine-run state of its own.
  const [agentCanvasTestRunById, setAgentCanvasTestRunById] = useState<
    Record<string, WorkflowAgentCanvasTestRunState>
  >({});
  const [triggerCanvasTestRunById, setTriggerCanvasTestRunById] = useState<
    Record<string, WorkflowAgentCanvasTestRunState>
  >({});
  const [humanCanvasTestRunById, setHumanCanvasTestRunById] = useState<
    Record<string, WorkflowHumanCanvasTestRunState>
  >({});
  const [fileUploadCanvasTestRunById, setFileUploadCanvasTestRunById] = useState<
    Record<string, WorkflowHumanCanvasTestRunState>
  >({});
  const [testRunClock, setTestRunClock] = useState(0);

  const [expandedNodeKeys, setExpandedNodeKeys] = useState<ReadonlySet<string>>(() => new Set());
  const allNodeKeys = useMemo(
    () => workflowAllNodeKeys(triggers, agents, humans, fileUploads),
    [triggers, agents, humans, fileUploads],
  );
  const allNodesExpanded = workflowAllNodesExpanded(allNodeKeys, expandedNodeKeys);
  const toggleAllNodesExpanded = useCallback(() => {
    setExpandedNodeKeys((prev) => workflowToggleAllExpanded(allNodeKeys, prev));
  }, [allNodeKeys]);
  const setNodeExpanded = useCallback((key: string, next: boolean) => {
    setExpandedNodeKeys((prev) => workflowSetNodeExpanded(prev, key, next));
  }, []);

  /** Per-node execution lists (loops yield one per iteration), oldest first. */
  const executionsByNode = useMemo(
    () => groupExecutionsByNode(executionSteps ?? []),
    [executionSteps],
  );

  const runStatusByNodeId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const step of executionSteps ?? []) {
      if (step?.nodeId) map[step.nodeId] = step.status;
    }
    return map;
  }, [executionSteps]);

  useEffect(() => {
    const nextRunState = (
      prev: Record<string, WorkflowAgentCanvasTestRunState>,
      ids: Set<string>,
    ) => {
      const now = Date.now();
      const next: Record<string, WorkflowAgentCanvasTestRunState> = {};
      for (const [nodeId, status] of Object.entries(runStatusByNodeId)) {
        if (!ids.has(nodeId)) continue;
        if (status === "running" || status === "pending") {
          const existing = prev[nodeId];
          next[nodeId] =
            existing?.phase === "running" ? existing : { phase: "running", startedAt: now };
        } else if (status === "succeeded") {
          next[nodeId] = { phase: "completed" };
        }
      }
      return next;
    };
    const agentIds = new Set(agents.map((a) => a.id));
    const triggerIds = new Set(triggers.map((t) => t.id));
    const nextHumans: Record<string, WorkflowHumanCanvasTestRunState> = {};
    for (const [nodeId, status] of Object.entries(runStatusByNodeId)) {
      if (!humans.some((h) => h.id === nodeId)) continue;
      if (status === "waiting") {
        nextHumans[nodeId] = { phase: "waiting" };
      } else if (status === "succeeded") {
        nextHumans[nodeId] = { phase: "completed" };
      } else if (status === "failed" || status === "cancelled") {
        nextHumans[nodeId] = { phase: "rejected" };
      }
    }
    const nextFileUploads: Record<string, WorkflowHumanCanvasTestRunState> = {};
    for (const [nodeId, status] of Object.entries(runStatusByNodeId)) {
      if (!fileUploads.some((f) => f.id === nodeId)) continue;
      if (status === "waiting") {
        nextFileUploads[nodeId] = { phase: "waiting" };
      } else if (status === "succeeded") {
        nextFileUploads[nodeId] = { phase: "completed" };
      } else if (status === "failed" || status === "cancelled") {
        nextFileUploads[nodeId] = { phase: "rejected" };
      }
    }
    setAgentCanvasTestRunById((prev) => nextRunState(prev, agentIds));
    setTriggerCanvasTestRunById((prev) => nextRunState(prev, triggerIds));
    setHumanCanvasTestRunById(nextHumans);
    setFileUploadCanvasTestRunById(nextFileUploads);
  }, [agents, fileUploads, humans, runStatusByNodeId, triggers]);

  const hasRunningCanvasTest = useMemo(
    () =>
      Object.values(agentCanvasTestRunById).some((s) => s.phase === "running") ||
      Object.values(triggerCanvasTestRunById).some((s) => s.phase === "running"),
    [agentCanvasTestRunById, triggerCanvasTestRunById],
  );
  const hasRunningOverlay = useMemo(() => {
    if (!nodeOverlays) return false;
    for (const overlay of nodeOverlays.values()) {
      if (overlay.kind === "running") return true;
    }
    return false;
  }, [nodeOverlays]);

  useEffect(() => {
    if (!hasRunningCanvasTest && !hasRunningOverlay) return;
    const id = window.setInterval(() => setTestRunClock((n) => n + 1), 100);
    return () => window.clearInterval(id);
  }, [hasRunningCanvasTest, hasRunningOverlay]);

  const onCollisionSize = useCallback((key: string, size: WorkflowNodeCollisionSize | null) => {
    if (size) collisionSizes.current.set(key, size);
    else collisionSizes.current.delete(key);
    forceTick((n) => n + 1);
  }, []);

  const agentNumberById = useMemo(() => agentNumberMap(agents), [agents]);

  // Presentation lookups — same derivation as WorkflowCanvas.
  const libraryOptions = useMemo(() => buildWorkflowLibraryOptions(agentOptions), [agentOptions]);
  const toolAgentInfoById = useMemo(() => buildToolAgentInfoById(toolAgents), [toolAgents]);
  const graphConnectedProviderSet = useMemo<ReadonlySet<string> | null>(
    () => (connectedProviders != null ? new Set(connectedProviders) : null),
    [connectedProviders],
  );

  const unreachable = useMemo(
    () => findUnreachableNodes(triggers, agents, humans, fileUploads ?? [], edges),
    [triggers, agents, humans, fileUploads, edges],
  );
  const unreachableAgentIds = useMemo(() => new Set(unreachable.agentIds), [unreachable]);
  const unreachableHumanIds = useMemo(() => new Set(unreachable.humanIds), [unreachable]);
  const unreachableFileUploadIds = useMemo(() => new Set(unreachable.fileUploadIds), [unreachable]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => setViewportSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit once when the viewport is first measured.
  useEffect(() => {
    if (fittedRef.current || viewportSize.w <= 0) return;
    fittedRef.current = true;
    setCamera(
      fitView(
        [...triggers, ...agents, ...humans, ...fileUploads],
        visibleViewportWidth(viewportSize.w, rightOcclusionPx),
        viewportSize.h,
      ),
    );
  }, [viewportSize, triggers, agents, humans, fileUploads, rightOcclusionPx]);

  const fitToView = useCallback(() => {
    if (viewportSize.w <= 0) return;
    setCamera(
      fitView(
        [...triggers, ...agents, ...humans, ...fileUploads],
        visibleViewportWidth(viewportSize.w, rightOcclusionPx),
        viewportSize.h,
      ),
    );
  }, [viewportSize, triggers, agents, humans, fileUploads, rightOcclusionPx]);

  const zoomBy = useCallback(
    (factor: number, cx?: number, cy?: number) => {
      setCamera((cam) => {
        const zoom = Math.min(GRAPH_VIEW_ZOOM_MAX, Math.max(GRAPH_VIEW_ZOOM_MIN, cam.zoom * factor));
        const px = cx ?? visibleViewportWidth(viewportSize.w, rightOcclusionPx) / 2;
        const py = cy ?? viewportSize.h / 2;
        // Keep the point under (px,py) fixed while zooming.
        const worldX = (px - cam.pan.x) / cam.zoom;
        const worldY = (py - cam.pan.y) / cam.zoom;
        return { zoom, pan: { x: px - worldX * zoom, y: py - worldY * zoom } };
      });
    },
    [viewportSize, rightOcclusionPx],
  );

  const panDragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const onBgPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setCamera((cam) => {
      panDragRef.current = { x: e.clientX, y: e.clientY, panX: cam.pan.x, panY: cam.pan.y };
      return cam;
    });
  }, []);
  const onBgPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = panDragRef.current;
    if (!d) return;
    const nx = d.panX + (e.clientX - d.x);
    const ny = d.panY + (e.clientY - d.y);
    setCamera((cam) => ({ ...cam, pan: { x: nx, y: ny } }));
  }, []);
  const endBgPan = useCallback(() => {
    panDragRef.current = null;
  }, []);

  // React 17+ binds `wheel` passively, so preventDefault() inside onWheel is a
  // no-op: the host page would scroll while the graph zooms. Bind non-passively
  // like the editor canvas does.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomBy(wheelZoomFactor(e.deltaY, e.ctrlKey), e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoomBy]);

  return (
    <div
      ref={viewportRef}
      // cn(), not a template literal: hosts fill a positioned parent with
      // `absolute inset-0`, and Tailwind emits `.relative` after `.absolute`,
      // so plain concatenation leaves this base class winning the cascade -
      // the viewport stops stretching, measures zero height (every child is
      // absolutely positioned), and the graph never draws.
      className={cn(
        "relative touch-none select-none overflow-hidden bg-[var(--bg-primary)]",
        className,
      )}
    >
      <div
        className="absolute inset-0"
        style={{
          transform: `translate(${camera.pan.x}px, ${camera.pan.y}px) scale(${camera.zoom})`,
          transformOrigin: "0 0",
          width: CANVAS_WORLD_PX,
          height: CANVAS_WORLD_PX,
        }}
      >
        <div
          className="absolute inset-0 cursor-grab active:cursor-grabbing"
          onPointerDown={onBgPointerDown}
          onPointerMove={onBgPointerMove}
          onPointerUp={endBgPan}
          onPointerCancel={endBgPan}
        />
        <svg className="pointer-events-none absolute inset-0 z-[1]" width={CANVAS_WORLD_PX} height={CANVAS_WORLD_PX} aria-hidden>
          <defs>
            <marker id="wgv-arrowhead" viewBox="0 0 10 10" markerWidth="10" markerHeight="10" refX="10" refY="5" orient="auto" markerUnits="userSpaceOnUse">
              <path d="M 0 0 L 10 5 L 0 10 Z" fill="var(--text-disabled)" />
            </marker>
          </defs>
          {edges.map((edge) => {
            const geo = workflowEdgeRoutedGeometry(
              edge.fromKind,
              edge.fromId,
              edge.toKind,
              edge.toId,
              triggers,
              agents,
              humans,
              fileUploads,
              { fromSide: edge.fromSide, toSide: edge.toSide },
              collisionSizeOf,
            );
            if (!geo) return null;
            const overlay = edgeOverlays?.get(edge.id) ?? null;
            const base = (
              <path
                key={overlay ? undefined : edge.id}
                d={geo.d}
                fill="none"
                stroke="var(--text-disabled)"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                markerEnd="url(#wgv-arrowhead)"
              />
            );
            if (!overlay) return base;
            return (
              // A path the run skipped fades back rather than snapping, as the run moves on.
              <g
                key={edge.id}
                style={{ opacity: overlay.taken ? 1 : 0.4, transition: "opacity var(--duration-slow) var(--ease-out)" }}
              >
                {base}
                {overlay.active ? (
                  // A live edge carries a comet toward its target; none under prefers-reduced-motion.
                  <EdgeComet d={geo.d} id={edge.id} zoom={camera.zoom} className="text-[var(--accent-blue)]" />
                ) : null}
              </g>
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 z-[2]">
          {triggers.map((t) => (
            <WorkflowCanvasNodeShell
              key={`trigger-${t.id}`}
              nodeKey={workflowNodeKey("trigger", t.id)}
              onCollisionSize={onCollisionSize}
              style={{ left: t.x, top: t.y, transform: "translate(-50%, -50%)" }}
              onSelect={onSelectNode ? () => onSelectNode("trigger", t.id) : undefined}
            >
              <WorkflowTriggerNode
                isSelected={selected?.kind === "trigger" && selected.id === t.id}
                trigger={t}
                canvasTriggerTestRun={triggerCanvasTestRunById[t.id] ?? null}
                canvasTestRunClock={testRunClock}
                runStep={stepForCanvasNode(executionSteps, t.id)}
                runExecutions={executionsForCanvasNode(executionsByNode, t.id)}
                showRunPayloads={showRunPayloads}
                runOverlay={nodeOverlays?.get(t.id) ?? null}
                runIterationBadge={iterationBadges?.get(t.id) ?? null}
                expanded={expandedNodeKeys.has(workflowNodeKey("trigger", t.id))}
                onExpandedChange={(next) =>
                  setNodeExpanded(workflowNodeKey("trigger", t.id), next)
                }
              />
            </WorkflowCanvasNodeShell>
          ))}
          {agents.map((a) => (
            <WorkflowCanvasNodeShell
              key={`agent-${a.id}`}
              nodeKey={workflowNodeKey("agent", a.id)}
              onCollisionSize={onCollisionSize}
              unreachable={unreachableAgentIds.has(a.id)}
              style={{ left: a.x, top: a.y, transform: "translate(-50%, -50%)" }}
              onSelect={onSelectNode ? () => onSelectNode("agent", a.id) : undefined}
            >
              <WorkflowAgentNode
                isSelected={selected?.kind === "agent" && selected.id === a.id}
                assigned={a.assigned}
                libraryName={a.libraryName}
                definitions={a.definitions}
                promptOverride={a.promptOverride}
                nodeInput={a.input}
                variables={a.variables}
                requiredInfo={a.requiredInfo}
                searchesDataroom={agentSearchesDataroom(a, toolAgentInfoById)}
                outputFormat={a.outputFormat}
                enabledToolIds={a.enabledToolIds}
                mergeStrategy={a.mergeStrategy}
                onFailure={a.onFailure}
                model={a.agentId != null ? libraryOptions.find((o) => o.id === a.agentId)?.model ?? null : null}
                toolCount={(() => {
                  if (a.agentId == null) return null;
                  const ta = toolAgentInfoById.get(a.agentId)?.toolAgent;
                  return ta ? toolAgentConnectableToolCount(ta, graphConnectedProviderSet) : null;
                })()}
                integration={
                  a.agentId != null
                    ? (() => {
                        const info = toolAgentInfoById.get(a.agentId);
                        return info ? { iconSlug: info.iconSlug, bundle: info.bundle } : null;
                      })()
                    : null
                }
                libraryVisual={(() => {
                  const opt =
                    (a.agentId != null ? libraryOptions.find((o) => o.id === a.agentId) : undefined) ??
                    (a.libraryName ? libraryOptions.find((o) => o.label === a.libraryName) : undefined);
                  return opt ? { Icon: opt.Icon, color: opt.iconColor } : null;
                })()}
                canvasAgentTestRun={agentCanvasTestRunById[a.id] ?? null}
                canvasTestRunClock={testRunClock}
                runStep={stepForCanvasNode(executionSteps, a.id)}
                runExecutions={executionsForCanvasNode(executionsByNode, a.id)}
                showRunPayloads={showRunPayloads}
                runOverlay={nodeOverlays?.get(a.id) ?? null}
                runIterationBadge={iterationBadges?.get(a.id) ?? null}
                agentNumber={agentNumberById[a.id]}
                expanded={expandedNodeKeys.has(workflowNodeKey("agent", a.id))}
                onExpandedChange={(next) => setNodeExpanded(workflowNodeKey("agent", a.id), next)}
              />
            </WorkflowCanvasNodeShell>
          ))}
          {humans.map((h) => (
            <WorkflowCanvasNodeShell
              key={`human-${h.id}`}
              nodeKey={workflowNodeKey("human", h.id)}
              onCollisionSize={onCollisionSize}
              unreachable={unreachableHumanIds.has(h.id)}
              style={{ left: h.x, top: h.y, transform: "translate(-50%, -50%)" }}
              onSelect={onSelectNode ? () => onSelectNode("human", h.id) : undefined}
            >
              <WorkflowHumanNode
                isSelected={selected?.kind === "human" && selected.id === h.id}
                prompt={h.prompt}
                mergeStrategy={h.mergeStrategy}
                onFailure={h.onFailure}
                canvasTestRun={humanCanvasTestRunById[h.id] ?? null}
                runStep={stepForCanvasNode(executionSteps, h.id)}
                runExecutions={executionsForCanvasNode(executionsByNode, h.id)}
                showRunPayloads={showRunPayloads}
                runOverlay={nodeOverlays?.get(h.id) ?? null}
                runIterationBadge={iterationBadges?.get(h.id) ?? null}
                approval={checkpointApproval?.nodeId === h.id ? checkpointApproval : null}
                expanded={expandedNodeKeys.has(workflowNodeKey("human", h.id))}
                onExpandedChange={(next) => setNodeExpanded(workflowNodeKey("human", h.id), next)}
              />
            </WorkflowCanvasNodeShell>
          ))}
          {fileUploads.map((f) => (
            <WorkflowCanvasNodeShell
              key={`file_upload-${f.id}`}
              nodeKey={workflowNodeKey("file_upload", f.id)}
              onCollisionSize={onCollisionSize}
              unreachable={unreachableFileUploadIds.has(f.id)}
              style={{ left: f.x, top: f.y, transform: "translate(-50%, -50%)" }}
              onSelect={onSelectNode ? () => onSelectNode("file_upload", f.id) : undefined}
            >
              <WorkflowFileUploadNode
                isSelected={selected?.kind === "file_upload" && selected.id === f.id}
                download={f.download}
                preset={f.preset}
                presetLocation={fileUploadPresetLocation(f)}
                prompt={f.prompt}
                mergeStrategy={f.mergeStrategy}
                onFailure={f.onFailure}
                canvasTestRun={fileUploadCanvasTestRunById[f.id] ?? null}
                runStep={stepForCanvasNode(executionSteps, f.id)}
                runExecutions={executionsForCanvasNode(executionsByNode, f.id)}
                showRunPayloads={showRunPayloads}
                runOverlay={nodeOverlays?.get(f.id) ?? null}
                runIterationBadge={iterationBadges?.get(f.id) ?? null}
                expanded={expandedNodeKeys.has(workflowNodeKey("file_upload", f.id))}
                onExpandedChange={(next) => setNodeExpanded(workflowNodeKey("file_upload", f.id), next)}
              />
            </WorkflowCanvasNodeShell>
          ))}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-0 z-10">
        <div className="pointer-events-auto absolute left-2 top-2 flex flex-col gap-2">
          {onExpandPanel ? (
            <CanvasIconButton label={expandPanelLabel ?? t("workflow.expandPanel", "Expand panel")} onClick={onExpandPanel}>
              <ChevronsRight className="size-5" strokeWidth={2} aria-hidden />
            </CanvasIconButton>
          ) : null}
          <CanvasIconButton label={t("workflow.zoomIn", "Zoom in")} onClick={() => zoomBy(1.1)}>
            <ZoomIn className="size-5" strokeWidth={2} aria-hidden />
          </CanvasIconButton>
          <CanvasIconButton label={t("workflow.zoomOut", "Zoom out")} onClick={() => zoomBy(1 / 1.1)}>
            <ZoomOut className="size-5" strokeWidth={2} aria-hidden />
          </CanvasIconButton>
          <CanvasIconButton label={t("workflow.fitToView", "Fit to view")} onClick={fitToView}>
            <Fullscreen className="size-5" strokeWidth={2} aria-hidden />
          </CanvasIconButton>
          <WorkflowExpandAllNodesButton
            allExpanded={allNodesExpanded}
            disabled={allNodeKeys.length === 0}
            onToggle={toggleAllNodesExpanded}
          />
        </div>
      </div>

      {/* Centred on the full canvas, not on the strip left visible by the
          drawer: the dock is a fixed landmark, so opening or closing a panel
          must not slide it out from under the cursor. */}
      {onRun || onStop ? (
        <div
          data-testid="workflow-run-dock"
          className="pointer-events-none absolute bottom-2 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center justify-end gap-2 px-3"
        >
          <div
            className="pointer-events-auto flex items-center gap-2.5 rounded-[14px] border border-solid border-border-subtle bg-[var(--bg-secondary)] px-4 py-3 shadow-bevel-soft"
            role="toolbar"
            aria-label={t("workflow.workflowTools", "Workflow tools")}
          >
            {onRun ? (
              <BottomBarIconButton
                label={t("workflow.run", "Run")}
                description={t("workflow.triggerRunDescription", "Trigger a run of this workflow.")}
                disabled={runDisabled}
                onClick={onRun}
              >
                {running ? <Spinner className="size-5" /> : <Play className="size-5" strokeWidth={2} aria-hidden />}
              </BottomBarIconButton>
            ) : null}
            {onStop ? (
              <BottomBarIconButton
                label={t("workflow.stop", "Stop")}
                description={t("workflow.cancelActiveRun", "Cancel the active run.")}
                disabled={stopDisabled}
                onClick={onStop}
              >
                {stopping ? <Spinner className="size-4" /> : <Square className="size-4 fill-current" strokeWidth={2} aria-hidden />}
              </BottomBarIconButton>
            ) : null}
          </div>
        </div>
      ) : null}

      <WorkflowCanvasMinimap
        triggers={triggers}
        agents={agents}
        humans={humans}
        fileUploads={fileUploads}
        camera={camera}
        viewportSize={viewportSize}
        unreachableAgentIds={unreachableAgentIds}
        unreachableHumanIds={unreachableHumanIds}
        unreachableFileUploadIds={unreachableFileUploadIds}
        onPanChange={(pan) => setCamera((cam) => ({ ...cam, pan }))}
      />
    </div>
  );
}
