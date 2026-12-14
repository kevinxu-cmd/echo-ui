/**
 * Run previews for Home's Action required zone - pure, so vitest covers the
 * status mapping directly.
 *
 * A preview is one run seen as its workflow: the active version's graph (node
 * ids and edges, which the library card's `WorkflowGraphShape` lacks) with each
 * node coloured by the latest step the run recorded for it. Rows draw the
 * graph small; the review panel draws it large and lists the same nodes as a
 * step timeline.
 */
import type { WorkflowGraphShape } from "~/components/workflow/workflow-graph-thumbnail-layout";
import { findRunFile, type RunFileRef } from "~/components/workflow/run/run-file-lookup";
import { parseReviewPayload } from "~/lib/review-payload";
import { stepDisplayName, type DefinitionNode } from "~/lib/workflow-view";
import type { RunDetail, RunStepDetail, WorkflowRunStatus, WorkflowTriggerType } from "~/lib/workflows.mappers";

/** Runs previewed per request: Home's list scrolls well before this many rows. */
export const RUN_PREVIEW_MAX = 12;

export type PreviewNodeStatus = "done" | "waiting" | "failed" | "running" | "pending" | "skipped";

export type PreviewNode = {
  id: string;
  type: string;
  label: string;
  status: PreviewNodeStatus;
  durationMs: number | null;
};

export type RunPreviewGraph = {
  nodes: PreviewNode[];
  /** Index pairs into `nodes`, the shape `layoutGraphThumbnail` takes. */
  edges: [number, number][];
};

export type RunPreview = {
  runId: string;
  workflowId: string;
  workflowName: string;
  runNumber: number;
  status: WorkflowRunStatus;
  triggerType: WorkflowTriggerType;
  createdByName: string | null;
  startedAt: number | null;
  createdAt: number;
  /** Null when the workflow has no active version to draw. */
  graph: RunPreviewGraph | null;
  /** The step the run is paused on, or the one it failed at. */
  focusStep: RunStepDetail | null;
  /** Label of the focus step's node, for the row and the panel title. */
  focusLabel: string | null;
  error: string | null;
  /** Succeeded steps a reviewer may re-run before deciding (trigger excluded). */
  rerunCandidates: { nodeId: string; label: string }[];
  /** False when the viewer may see the run but not its payloads. */
  payloadsVisible: boolean;
  /** Attachments of the email under review, named from earlier steps' outputs the preview does not carry. */
  reviewFiles: RunFileRef[];
};

export function previewNodeStatus(status: WorkflowRunStatus | undefined): PreviewNodeStatus {
  switch (status) {
    case "succeeded":
      return "done";
    case "waiting":
      return "waiting";
    case "failed":
    case "rejected":
      return "failed";
    case "running":
      return "running";
    case "cancelled":
      return "skipped";
    case "pending":
    case undefined:
      return "pending";
  }
}

/**
 * The latest step per node. Steps arrive in execution order, and a loop body
 * yields one per iteration, so the last one seen is the node's current state.
 */
function latestStepByNode(steps: readonly RunStepDetail[]): Map<string, RunStepDetail> {
  const byNode = new Map<string, RunStepDetail>();
  for (const step of steps) byNode.set(step.nodeId, step);
  return byNode;
}

/**
 * The run's own steps as a chain, for when the active version's graph does not
 * describe this run (it ran an older version whose nodes were since replaced).
 * Loses the branches and the steps still to come, but every mark is true.
 */
function stepChain(steps: readonly RunStepDetail[]): RunPreviewGraph | null {
  const latest = latestStepByNode(steps);
  if (latest.size === 0) return null;
  const nodes = [...latest.values()].map(
    (step): PreviewNode => ({
      id: step.nodeId,
      type: step.nodeType,
      label: stepDisplayName(step),
      status: previewNodeStatus(step.status),
      durationMs: step.durationMs,
    }),
  );
  return { nodes, edges: nodes.slice(1).map((_, i) => [i, i + 1]) };
}

export function buildRunPreviewGraph(
  nodes: readonly DefinitionNode[],
  steps: readonly RunStepDetail[],
  labelFor: (node: DefinitionNode) => string,
): RunPreviewGraph | null {
  // The API serves only the active version's definition. A run on an older
  // version can name nodes it no longer has; drawing it on the new graph would
  // show its failure nowhere, so it gets its own steps instead.
  const known = new Set(nodes.map((node) => node.id));
  if (nodes.length === 0 || steps.some((step) => !known.has(step.nodeId))) return stepChain(steps);
  const latest = latestStepByNode(steps);
  const indexOf = new Map(nodes.map((node, i) => [node.id, i]));
  const edges: [number, number][] = [];
  nodes.forEach((node, from) => {
    for (const edge of node.edges) {
      const to = indexOf.get(edge.to);
      if (to != null && to !== from) edges.push([from, to]);
    }
  });
  return {
    nodes: nodes.map((node) => {
      const step = latest.get(node.id);
      return {
        id: node.id,
        type: node.type,
        label: step?.agentName?.trim() || labelFor(node),
        status: previewNodeStatus(step?.status),
        durationMs: step?.durationMs ?? null,
      };
    }),
    edges,
  };
}

/** The shape `layoutGraphThumbnail` lays out, so the preview reads like the library card. */
export function previewShape(graph: RunPreviewGraph): WorkflowGraphShape {
  return { nodes: graph.nodes.map((node) => ({ type: node.type })), edges: graph.edges };
}

/** An edge is travelled once its source finished and its target was reached. */
export function edgeTravelled(graph: RunPreviewGraph, from: number, to: number): boolean {
  const target = graph.nodes[to].status;
  return graph.nodes[from].status === "done" && target !== "pending" && target !== "skipped";
}

/** The step a reviewer acts on: the paused one, else the one that failed. */
export function focusStepOf(steps: readonly RunStepDetail[]): RunStepDetail | null {
  const latest = [...latestStepByNode(steps).values()].reverse();
  return (
    latest.find((step) => step.status === "waiting") ??
    latest.find((step) => step.status === "failed" || step.status === "rejected") ??
    null
  );
}

/**
 * Whether a preview still describes the pause the row is on. Rows know the
 * waiting step from the Priority poll; a preview fetched for an earlier
 * checkpoint of the same run must not be decided against.
 */
export function previewIsCurrent(preview: RunPreview, waitingStepId: string | null): boolean {
  return waitingStepId == null || preview.focusStep == null || preview.focusStep.id === waitingStepId;
}

export function buildRunPreview(input: {
  run: RunDetail;
  nodes: readonly DefinitionNode[];
  labelFor: (node: DefinitionNode) => string;
  payloadsVisible: boolean;
}): RunPreview {
  const { run, nodes, labelFor, payloadsVisible } = input;
  const graph = buildRunPreviewGraph(nodes, run.steps, labelFor);
  const focusStep = focusStepOf(run.steps);
  const labelOf = (nodeId: string) => graph?.nodes.find((node) => node.id === nodeId)?.label ?? null;
  const rerunCandidates =
    focusStep?.status === "waiting" && graph
      ? graph.nodes
          .filter((node) => node.status === "done" && node.type !== "trigger" && node.id !== focusStep.nodeId)
          .map((node) => ({ nodeId: node.id, label: node.label }))
      : [];
  return {
    runId: run.id,
    workflowId: run.workflowId,
    workflowName: run.workflowName,
    runNumber: run.runNumber,
    status: run.status,
    triggerType: run.triggerType,
    createdByName: run.createdByName,
    startedAt: run.startedAt,
    createdAt: run.createdAt,
    graph,
    focusStep,
    focusLabel: focusStep ? labelOf(focusStep.nodeId) : null,
    error: focusStep?.error ?? run.error,
    rerunCandidates,
    payloadsVisible,
    reviewFiles:
      focusStep?.status === "waiting"
        ? (parseReviewPayload(focusStep.inputData)?.attachments ?? []).flatMap((id) => findRunFile(run.steps, id) ?? [])
        : [],
  };
}
