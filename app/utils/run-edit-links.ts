import {
  workflowEditHref,
  type EditableDraftSource,
} from "~/components/workflow/workflow-draft-entry-logic";
import type { RunDetail, RunStepDetail, WorkflowSummary } from "~/lib/workflows.mappers";

const CANVAS_NODE_TYPES = new Set(["trigger", "agent", "condition", "checkpoint", "file_upload", "file_download"]);

export function agentEditHref(agentId: string): string {
  return `/agent-library/${encodeURIComponent(agentId)}?edit=1`;
}

export type StepEditLinks = {
  node: string | null;
  agent: string | null;
};

type EditableWorkflow = EditableDraftSource;

export function runEditSource(
  workflow: Pick<WorkflowSummary, "id" | "createdBy" | "sourceDraftId">,
  run: Pick<RunDetail, "sourceDraftId" | "sourceDraftVersionId">,
): EditableWorkflow {
  return {
    id: workflow.id,
    createdBy: workflow.createdBy,
    sourceDraftId: run.sourceDraftId ?? workflow.sourceDraftId,
    sourceDraftVersionId: run.sourceDraftId != null ? run.sourceDraftVersionId : null,
  };
}

export function stepEditLinks(
  step: Pick<RunStepDetail, "nodeId" | "nodeType" | "agentId">,
  workflow: EditableWorkflow | null,
  viewerId: string | null,
): StepEditLinks {
  return {
    node:
      workflow != null && CANVAS_NODE_TYPES.has(step.nodeType)
        ? workflowEditHref(workflow, viewerId, step.nodeId)
        : null,
    agent: step.agentId ? agentEditHref(step.agentId) : null,
  };
}
