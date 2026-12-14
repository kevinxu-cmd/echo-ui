import type { TFunction } from "i18next";

import type { WorkflowIssue } from "~/lib/workflows.mappers";
import { agentNumberMap, fileNodeTitle, type CanvasGraph } from "./canvas-model";

export type WorkflowIssueNode = {
  kind: "trigger" | "agent" | "human" | "file_upload";
  id: string;
  label: string;
};

const NODE_ID_PARAMS = ["node_id", "target", "condition_id", "loop_id"] as const;

export function workflowIssueNodes(graph: CanvasGraph, t: TFunction): Map<string, WorkflowIssueNode> {
  const nodes = new Map<string, WorkflowIssueNode>();
  for (const trigger of graph.triggers ?? []) {
    nodes.set(trigger.id, { kind: "trigger", id: trigger.id, label: trigger.title?.trim() || t("workflow.trigger", "Trigger") });
  }
  const numbers = agentNumberMap(graph.agents ?? []);
  for (const agent of graph.agents ?? []) {
    nodes.set(agent.id, { kind: "agent", id: agent.id, label: agent.libraryName?.trim() || numbers[agent.id] || t("workflow.agent", "Agent") });
  }
  for (const human of graph.humans ?? []) {
    nodes.set(human.id, { kind: "human", id: human.id, label: t("workflow.checkpoint", "Checkpoint") });
  }
  for (const file of graph.fileUploads ?? []) {
    nodes.set(file.id, { kind: "file_upload", id: file.id, label: fileNodeTitle(file) });
  }
  return nodes;
}

export function workflowIssueMessage(
  issue: WorkflowIssue,
  t: TFunction,
  nodes?: ReadonlyMap<string, WorkflowIssueNode>,
): string {
  const params: Record<string, string | number> = { ...issue.params };
  for (const key of NODE_ID_PARAMS) {
    const value = params[key];
    const label = typeof value === "string" ? nodes?.get(value)?.label : undefined;
    if (label) params[key] = label;
  }
  return t(`workflow.issue.${issue.code}`, { ...params, defaultValue: issue.message });
}

export function presetErrorMessage(
  code: string | null,
  params: Record<string, string | number>,
  fallback: string | null,
  t: TFunction,
): string | null {
  if (!code) return fallback;
  const target =
    typeof params.target === "string"
      ? t(`workflow.presetError.target.${params.target}`, { defaultValue: params.target })
      : undefined;
  return t(`workflow.presetError.${code}`, {
    ...params,
    ...(target ? { target } : {}),
    defaultValue: fallback ?? code,
  });
}
