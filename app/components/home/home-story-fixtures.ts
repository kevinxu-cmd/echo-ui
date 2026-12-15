// A small org's home page: three workflows, a few agents, runs over the last
// six hours, and two runs that need someone. Shared by the home stories.
import type { RunStepDetail } from "~/lib/workflows.mappers";
import type { HomeConsoleData, LaneRun } from "./home-console-core";
import type { AttentionRow, EditedRow, HomeAgentCard, HomeWorkflowCard, OnboardingStep, StartCard } from "./home-core";
import type { AgentGlyphMeta } from "./home-edited-list";
import type { RunPreview } from "./run-preview-core";

const HOUR = 3_600_000;
// Thursday 2026-11-12 15:30 UTC.
export const NOW = Date.UTC(2026, 10, 12, 15, 30);

const SHAPE = {
  nodes: [{ type: "trigger" }, { type: "agent" }, { type: "checkpoint" }, { type: "agent" }],
  edges: [
    [0, 1],
    [1, 2],
    [2, 3],
  ],
};

function workflow(id: string, name: string, iconName: string, over: Partial<HomeWorkflowCard> = {}): HomeWorkflowCard {
  return {
    id,
    name,
    iconName,
    graphShape: SHAPE,
    triggerKinds: ["manual"],
    cronExpression: null,
    cronTimezone: null,
    nodeCount: 4,
    connectorProviders: ["gmail"],
    lastRunAt: NOW - HOUR,
    updatedAt: NOW - 3 * 24 * HOUR,
    runCount: 42,
    description: "",
    ownedByUser: true,
    publishedByName: null,
    ...over,
  };
}

export const STORY_WORKFLOWS: HomeWorkflowCard[] = [
  workflow("w-invoice", "Invoice sync", "Receipt", { description: "Reads supplier invoices from email and files them." }),
  workflow("w-triage", "Support triage", "LifeBuoy", { description: "Sorts new tickets and drafts a first reply.", triggerKinds: ["webhook"] }),
  workflow("w-digest", "Weekly digest", "Newspaper", {
    description: "Summarizes the week's deals for the sales channel.",
    triggerKinds: ["cron"],
    cronExpression: "0 9 * * 1",
    cronTimezone: "UTC",
  }),
];

function agent(id: string, name: string, iconName: string, color: string, blurb: string, tags: string[]): HomeAgentCard {
  return {
    id,
    name,
    iconName,
    color,
    blurb,
    tags,
    connectorProviders: [],
    updatedAt: NOW - 2 * 24 * HOUR,
    runCount: 18,
    usage: 3,
    ownedByUser: true,
    publishedByName: null,
  };
}

export const STORY_AGENTS: HomeAgentCard[] = [
  agent("a-contract", "Contract Analyst", "Scale", "#2563eb", "Reads contracts and flags unusual terms.", ["Legal"]),
  agent("a-support", "Support Drafter", "Headset", "#16a34a", "Drafts replies in the support team's voice.", ["Support"]),
  agent("a-research", "Market Researcher", "Telescope", "#7c3aed", "Finds and summarizes competitor news.", ["Research"]),
];

export const STORY_START_CARDS = {
  agents: STORY_AGENTS.map((a, i): StartCard => ({ kind: "agent", id: a.id, pinned: i === 0, agent: a })),
  workflows: STORY_WORKFLOWS.map((w): StartCard => ({ kind: "workflow", id: w.id, pinned: false, workflow: w })),
};

export const STORY_AGENT_META: Record<string, AgentGlyphMeta> = Object.fromEntries(
  STORY_AGENTS.map((a) => [a.id, { iconName: a.iconName, color: a.color }]),
);

export const STORY_EDITED: EditedRow[] = [
  { kind: "workflow", id: "w-invoice", title: "Invoice sync", agentId: null, iconName: "Receipt", editedAt: NOW - 20 * 60_000 },
  { kind: "agent", id: "a-contract", title: "Contract Analyst", agentId: "a-contract", iconName: null, editedAt: NOW - 3 * HOUR },
  { kind: "workflow", id: "w-digest", title: "Weekly digest", agentId: null, iconName: "Newspaper", editedAt: NOW - 26 * HOUR },
  { kind: "agent", id: "a-support", title: "Support Drafter", agentId: "a-support", iconName: null, editedAt: NOW - 4 * 24 * HOUR },
];

export const STORY_STEPS: OnboardingStep[] = [
  { key: "create-agent", done: true, required: true },
  { key: "add-knowledge", done: false, required: true },
  { key: "run-task", done: false, required: false },
  { key: "build-workflow", done: false, required: false },
];

export const STORY_ATTENTION: AttentionRow[] = [
  {
    id: "run:r-41",
    kind: "waiting",
    title: "Invoice sync",
    href: "/workflow/w-invoice?tab=runs&run=r-41",
    at: NOW - 25 * 60_000,
    runId: "r-41",
    createdBy: "me",
    waitingStep: { id: "s-3", nodeType: "checkpoint" },
  },
  {
    id: "run:r-17",
    kind: "failed",
    title: "Support triage",
    href: "/workflow/w-triage?tab=runs&run=r-17",
    at: NOW - 2 * HOUR,
    runId: "r-17",
    createdBy: "me",
  },
  {
    id: "agent:a-research",
    kind: "preparing",
    title: "Market Researcher",
    href: "/agent-library/a-research",
    at: NOW - 5 * 60_000,
  },
];

function step(over: Partial<RunStepDetail>): RunStepDetail {
  return {
    id: "s-3",
    nodeId: "n-3",
    nodeType: "checkpoint",
    agentId: null,
    agentName: null,
    status: "waiting",
    inputData: null,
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
    startedAt: null,
    completedAt: null,
    durationMs: null,
    ...over,
  };
}

const GRAPH = (failedAt: number | null) => ({
  nodes: ["Email received", "Extract invoice", "Approve booking", "File in ledger"].map((label, i) => ({
    id: `n-${i}`,
    type: SHAPE.nodes[i]!.type,
    label,
    status:
      failedAt == null
        ? i < 2
          ? ("done" as const)
          : i === 2
            ? ("waiting" as const)
            : ("pending" as const)
        : i < failedAt
          ? ("done" as const)
          : i === failedAt
            ? ("failed" as const)
            : ("pending" as const),
    durationMs: i < 2 ? 1_800 + i * 900 : null,
  })),
  edges: [
    [0, 1],
    [1, 2],
    [2, 3],
  ] as [number, number][],
});

export const STORY_PREVIEWS: Record<string, RunPreview> = {
  "r-41": {
    runId: "r-41",
    workflowId: "w-invoice",
    workflowName: "Invoice sync",
    runNumber: 41,
    status: "waiting",
    triggerType: "manual",
    createdByName: "Dana Reyes",
    startedAt: NOW - 26 * 60_000,
    createdAt: NOW - 26 * 60_000,
    graph: GRAPH(null),
    focusStep: step({
      inputData: "Book invoice 4471 from Northwind Freight: $12,480.00, due December 1, to account 6100 Freight.",
    }),
    focusLabel: "Approve booking",
    error: null,
    rerunCandidates: [{ nodeId: "n-1", label: "Extract invoice" }],
    payloadsVisible: true,
    reviewFiles: [],
  },
  "r-17": {
    runId: "r-17",
    workflowId: "w-triage",
    workflowName: "Support triage",
    runNumber: 17,
    status: "failed",
    triggerType: "webhook",
    createdByName: "Dana Reyes",
    startedAt: NOW - 2 * HOUR,
    createdAt: NOW - 2 * HOUR,
    graph: GRAPH(1),
    focusStep: step({ id: "s-1", nodeId: "n-1", nodeType: "agent", status: "failed", error: "The model timed out after 60 seconds." }),
    focusLabel: "Extract invoice",
    error: "The model timed out after 60 seconds.",
    rerunCandidates: [],
    payloadsVisible: true,
    reviewFiles: [],
  },
};

function laneRun(id: string, workflowId: string, workflowName: string, startAgo: number, minutes: number, status: LaneRun["status"]): LaneRun {
  const startedAt = NOW - startAgo * 60_000;
  return {
    id,
    workflowId,
    workflowName,
    status,
    createdAt: startedAt,
    startedAt,
    completedAt: status === "running" || status === "waiting" ? null : startedAt + minutes * 60_000,
  };
}

const RUNS: LaneRun[] = [
  laneRun("r-36", "w-invoice", "Invoice sync", 330, 4, "succeeded"),
  laneRun("r-37", "w-invoice", "Invoice sync", 250, 5, "succeeded"),
  laneRun("r-38", "w-invoice", "Invoice sync", 170, 3, "succeeded"),
  laneRun("r-39", "w-invoice", "Invoice sync", 95, 6, "succeeded"),
  laneRun("r-41", "w-invoice", "Invoice sync", 26, 0, "waiting"),
  laneRun("r-15", "w-triage", "Support triage", 300, 2, "succeeded"),
  laneRun("r-16", "w-triage", "Support triage", 200, 2, "succeeded"),
  laneRun("r-17", "w-triage", "Support triage", 120, 3, "failed"),
  laneRun("r-18", "w-triage", "Support triage", 8, 0, "running"),
  laneRun("r-5", "w-digest", "Weekly digest", 280, 9, "succeeded"),
];

function series(from: number, buckets: number) {
  return {
    bucketMs: HOUR,
    items: Array.from({ length: buckets }, (_, i) => {
      const start = from + i * HOUR;
      const inBucket = RUNS.filter((r) => r.createdAt >= start && r.createdAt < start + HOUR);
      const count = (status: LaneRun["status"]) => inBucket.filter((r) => r.status === status).length;
      return {
        start,
        total: inBucket.length,
        succeeded: count("succeeded"),
        failed: count("failed"),
        running: count("running"),
        waiting: count("waiting"),
        cancelled: 0,
        rejected: 0,
        pending: 0,
      };
    }),
  };
}

export const STORY_CONSOLE: HomeConsoleData = {
  window: "6h",
  lastVisitMs: NOW - 4 * HOUR,
  fromMs: NOW - 6 * HOUR,
  toMs: NOW,
  series: series(NOW - 6 * HOUR, 6),
  runs: { items: RUNS, truncated: false },
  todaySeries: series(Date.UTC(2026, 10, 12), 16),
  orgName: "Northwind",
  connections: [
    { provider: "gmail", connected: true },
    { provider: "google_drive", connected: true },
    { provider: "slack", connected: false },
  ],
  priorityLoaded: true,
  workflowsLoaded: true,
};
