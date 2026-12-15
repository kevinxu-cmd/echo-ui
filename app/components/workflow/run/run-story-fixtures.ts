// A finished refund run and its steps, shared by the run stories.
import type { RunDetail, RunStepDetail } from "~/lib/workflows.mappers";

export const T0 = new Date(2026, 8, 1, 11, 58, 12).getTime();

export function step(over: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "step-2",
    nodeId: "review",
    nodeType: "human",
    agentId: null,
    agentName: null,
    status: "waiting",
    inputData: JSON.stringify({ refund: 120, order: 8812 }, null, 2),
    outputData: null,
    model: null,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    startedAt: T0,
    completedAt: null,
    durationMs: null,
    ...over,
  };
}

export function detail(over: Partial<RunDetail> = {}): RunDetail {
  return {
    id: "run-1",
    workflowId: "wf-1",
    workflowName: "Refund triage",
    runNumber: 12,
    versionId: "ver-3",
    versionNumber: 3,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "manual",
    input: { ticket: 8812 },
    output: "Refund approved for order 8812.",
    error: null,
    runError: null,
    durationMs: 4200,
    totalTokens: 1558,
    totalCost: 0.0123,
    createdBy: "user-1",
    createdByName: "Org Admin",
    createdAt: T0,
    startedAt: T0,
    completedAt: T0 + 4200,
    steps: [],
    events: [],
    actions: [],
    ...over,
  };
}
