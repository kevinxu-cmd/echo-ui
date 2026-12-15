// One org's week of runs, workflows, and chats, shared by the Dashboard's stories.
import type { LogStats } from "~/lib/audit-logs.server";
import type { PriorityItem } from "~/lib/priority-types";
import type { OrgRunStats, RunSeries, RunSummary, WorkflowRunRollup } from "~/lib/workflows.mappers";
import { resolveOverviewWindow } from "~/utils/audit-logs-overview";

export const NOW = new Date(2026, 8, 1, 12, 0, 0).getTime();
export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;
export const SEARCH = new URLSearchParams("range=7d");
export const WINDOW = resolveOverviewWindow(SEARCH, NOW);

export const RUN_SERIES: RunSeries = {
  bucketMs: DAY,
  items: [
    [6, 0, 0],
    [9, 1, 0],
    [4, 0, 1],
    [0, 0, 0],
    [11, 3, 0],
    [7, 0, 2],
    [5, 1, 1],
  ].map(([succeeded, failed, waiting], index) => ({
    start: NOW - (6 - index) * DAY,
    total: succeeded + failed + waiting,
    succeeded,
    failed,
    running: 0,
    waiting,
    cancelled: 0,
    rejected: 0,
    pending: 0,
  })),
};

export function rollup(over: Partial<WorkflowRunRollup> & { workflowId: string }): WorkflowRunRollup {
  return {
    workflowName: over.workflowId,
    workflowOpenable: true,
    total: 0,
    succeeded: 0,
    failed: 0,
    running: 0,
    waiting: 0,
    cancelled: 0,
    rejected: 0,
    pending: 0,
    lastRunAt: NOW - 60_000,
    medianDurationMs: 4_200,
    ...over,
  };
}

export function run(over: Partial<RunSummary> & { id: string; workflowId: string }): RunSummary {
  return {
    workflowName: "Support Escalation",
    runNumber: 1,
    versionNumber: 1,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "webhook",
    input: null,
    nodeCount: 3,
    succeededCount: 3,
    failedCount: 0,
    durationMs: 4_200,
    totalTokens: 1_200,
    totalCost: null,
    createdBy: "u1",
    createdByName: "Dana Q",
    createdAt: NOW - 3 * HOUR,
    startedAt: NOW - 3 * HOUR,
    completedAt: NOW - 3 * HOUR + 4_200,
    ...over,
  };
}

export function logStats(over: Partial<LogStats> = {}): LogStats {
  return {
    totalChats: 42,
    totalRounds: 310,
    avgAlignmentScore: 71.4,
    driftRounds: 24,
    stableRounds: 280,
    refusalRounds: 6,
    mildDriftRounds: 0,
    moderateDriftRounds: 0,
    severeDriftRounds: 0,
    driftRate: 0.077,
    ...over,
  };
}

export const ROLLUPS: WorkflowRunRollup[] = [
  rollup({
    workflowId: "wf-sync",
    workflowName: "Store Knowledge Sync",
    total: 12,
    succeeded: 1,
    failed: 10,
    cancelled: 1,
    medianDurationMs: 28_400,
  }),
  rollup({
    workflowId: "wf-invoice",
    workflowName: "Invoice Reconciliation",
    total: 9,
    succeeded: 6,
    failed: 2,
    waiting: 1,
    cancelled: 0,
    rejected: 0,
    pending: 0,
    medianDurationMs: 61_000,
  }),
  rollup({
    workflowId: "wf-watch",
    workflowName: "Price & Stock Watch",
    total: 18,
    succeeded: 15,
    running: 1,
    waiting: 2,
  }),
  rollup({
    workflowId: "wf-digest",
    workflowName: "Weekly Digest",
    total: 5,
    succeeded: 5,
    medianDurationMs: 900,
  }),
];

export const HEALTHY_ROLLUPS = ROLLUPS.filter((r) => r.failed === 0);

export const ORG_RUNS: RunSummary[] = Array.from({ length: 44 }, (_, index) => {
  const day = index % 7;
  const workflow = ROLLUPS[index % ROLLUPS.length];
  const status =
    index % 9 === 0 ? "failed" : index % 11 === 0 ? "waiting" : index % 13 === 0 ? "running" : "succeeded";
  return run({
    id: `r-${index}`,
    workflowId: workflow.workflowId,
    workflowName: workflow.workflowName,
    status: status as RunSummary["status"],
    runNumber: index + 1,
    durationMs: 400 * (1 + (index % 17)) ** 2,
    createdAt: NOW - (6 - day) * DAY - (index % 5) * HOUR,
  });
});

export const RUN_STATS: OrgRunStats = {
  total: 44,
  succeeded: 27,
  failed: 12,
  running: 2,
  waiting: 3,
  cancelled: 0,
  rejected: 0,
  pending: 0,
  medianDurationMs: 28_400,
};

export const WAITING_RUNS: RunSummary[] = [
  run({
    id: "r-wait-1",
    workflowId: "wf-invoice",
    workflowName: "Invoice Reconciliation",
    status: "waiting",
    runNumber: 7,
    createdAt: NOW - 9 * HOUR,
    startedAt: NOW - 9 * HOUR,
    completedAt: null,
  }),
  run({
    id: "r-wait-2",
    workflowId: "wf-watch",
    workflowName: "Price & Stock Watch",
    status: "waiting",
    runNumber: 22,
    createdAt: NOW - 5 * HOUR,
    startedAt: NOW - 5 * HOUR,
    completedAt: null,
  }),
  run({
    id: "r-wait-3",
    workflowId: "wf-watch",
    workflowName: "Price & Stock Watch",
    status: "waiting",
    runNumber: 23,
    createdAt: NOW - 40 * 60 * 1000,
    startedAt: NOW - 40 * 60 * 1000,
    completedAt: null,
  }),
  run({
    id: "r-wait-4",
    workflowId: "wf-sync",
    workflowName: "Store Knowledge Sync",
    status: "waiting",
    runNumber: 4,
    createdAt: NOW - 12 * 60 * 1000,
    startedAt: NOW - 12 * 60 * 1000,
    completedAt: null,
  }),
];

export const PRIORITY_ITEMS: PriorityItem[] = [
  {
    id: "chat:c-1",
    group: "chats",
    kind: "severeDrift",
    title: "Refund for order 8812",
    href: "/audit-logs/chats/c-1",
    at: NOW - 45 * 60 * 1000,
  },
  {
    id: "chat:c-2",
    group: "chats",
    kind: "assistantRefusal",
    title: "Contract review, clause 14",
    href: "/audit-logs/chats/c-2",
    at: NOW - 2 * HOUR,
  },
  {
    id: "chat:c-3",
    group: "chats",
    kind: "severeDrift",
    title: "Shipping address change",
    href: "/audit-logs/chats/c-3",
    at: NOW - 5 * HOUR,
  },
];

export const AGENT_STATS = [
  {
    id: "a-1",
    name: "Support Triage",
    stats: logStats({ totalChats: 20, totalRounds: 140, driftRounds: 26, stableRounds: 110, refusalRounds: 4, driftRate: 0.186 }),
  },
  {
    id: "a-2",
    name: "Contract Reader",
    stats: logStats({ totalChats: 9, totalRounds: 60, driftRounds: 5, stableRounds: 53, refusalRounds: 2, driftRate: 0.083, avgAlignmentScore: 52 }),
  },
  {
    id: "a-3",
    name: "Billing Assistant",
    stats: logStats({ totalChats: 13, totalRounds: 110, driftRounds: 3, stableRounds: 107, refusalRounds: 0, driftRate: 0.027, avgAlignmentScore: 78.2 }),
  },
];
