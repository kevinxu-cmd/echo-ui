import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";

import type { RunDetail, RunEvent, RunStepAction, RunStepDetail } from "~/lib/workflows.mappers";
import { RunAuditTable } from "./run-audit-table";
import { RunSummary } from "./run-summary";

const T0 = new Date(2026, 8, 1, 11, 58, 12).getTime();

function step(id: string, from: number, to: number, over: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id,
    nodeId: id,
    nodeType: "agent",
    agentId: null,
    agentName: null,
    model: null,
    status: "succeeded",
    inputData: null,
    outputData: null,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    startedAt: T0 + from,
    completedAt: T0 + to,
    durationMs: to - from,
    ...over,
  };
}

function event(id: string, kind: string, at: number, over: Partial<RunEvent> = {}): RunEvent {
  return { id, kind, actorId: null, actorName: null, nodeId: null, meta: {}, createdAt: T0 + at, ...over };
}

function toolCall(id: string, nodeId: string, toolName: string, at: number): RunStepAction {
  return {
    id,
    stepId: nodeId,
    nodeId,
    sequence: 0,
    toolName,
    callId: null,
    status: "succeeded",
    arguments: null,
    output: null,
    error: null,
    argumentsTruncated: false,
    outputTruncated: false,
    createdAt: T0 + at,
  };
}

const RUN: RunDetail = {
  id: "run-1",
  workflowId: "wf-1",
  workflowName: "Store Knowledge Sync",
  runNumber: 12,
  versionId: "v-1",
  versionNumber: 1,
  sourceDraftId: null,
  sourceDraftVersionId: null,
  status: "failed",
  triggerType: "api",
  input: null,
  output: null,
  error: null,
  runError: null,
  durationMs: 27_800,
  totalTokens: null,
  totalCost: null,
  createdBy: "u1",
  createdByName: "Sam Ortega",
  createdAt: T0,
  startedAt: T0,
  completedAt: T0 + 27_800,
  steps: [
    step("trigger_weekly", 0, 2, { nodeType: "trigger" }),
    step("Site Surveyor", 2, 9_400, { agentName: "Site Surveyor", tokenUsage: { promptTokens: 38_400, completionTokens: 1_300 }, cost: 0.03 }),
    step("Manager approval", 9_400, 15_000, { nodeType: "checkpoint" }),
    step("Catalog Writer", 15_000, 27_800, {
      agentName: "Catalog Writer",
      status: "failed",
      attempt: 2,
      tokenUsage: { promptTokens: 76_600, completionTokens: 9_100 },
      cost: 0.25,
    }),
  ],
  events: [
    event("e0", "run_enqueued", 0),
    event("e1", "checkpoint_decision", 14_900, {
      nodeId: "Manager approval",
      actorName: "Dana Whitfield",
      meta: { decision: "approved", comment: "Go ahead." },
    }),
    event("e2", "step_attempt_failed", 20_500, { nodeId: "Catalog Writer", meta: { attempt: 1 } }),
  ],
  actions: [
    toolCall("t1", "Site Surveyor", "crawl_site", 9_400),
    toolCall("t2", "Site Surveyor", "read_sitemap", 9_400),
  ],
};

// The run page stacks the summary above the table inside one card, so the story does too.
const withCard: Decorator = (Story, { args }) => (
  <div className="flex h-[560px] flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
    <RunSummary run={args.run as RunDetail} />
    <Story />
  </div>
);

const meta = {
  title: "Features/Logs/RunAuditTable",
  component: RunAuditTable,
  decorators: [withCard],
  args: { run: RUN, selectedStepId: null, onSelectStep: () => {} },
} satisfies Meta<typeof RunAuditTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Failed: Story = {};

export const InFlight: Story = {
  args: {
    run: {
      ...RUN,
      status: "running",
      completedAt: null,
      durationMs: null,
      steps: [
        ...RUN.steps.slice(0, 3),
        step("Catalog Writer", 15_000, 0, { status: "running", completedAt: null, durationMs: null }),
      ],
      events: RUN.events.slice(0, 2),
    },
    readAtMs: T0 + 24_000,
  },
};

const UNTIMED = { startedAt: null, completedAt: null };

/** The run's times cannot build a timeline: every row reads its duration and cost as text. */
export const NoTimeline: Story = {
  args: {
    run: {
      ...RUN,
      ...UNTIMED,
      steps: [
        step("trigger_weekly", 0, 2, { nodeType: "trigger", ...UNTIMED }),
        step("Site Surveyor", 2, 9_400, { ...UNTIMED, cost: 0.0412 }),
        step("Manager approval", 9_400, 15_000, { nodeType: "checkpoint", ...UNTIMED }),
        step("Catalog Writer", 15_000, 27_800, { status: "failed", attempt: 2, ...UNTIMED, cost: 0.118 }),
      ],
      events: [],
    },
  },
};

/** One step has no start time, so it has no bar: its reading sits at the start of the track. */
export const StepWithoutStart: Story = {
  args: {
    run: {
      ...RUN,
      steps: [
        ...RUN.steps.slice(0, 2),
        step("Manager approval", 9_400, 15_000, { nodeType: "checkpoint", ...UNTIMED, durationMs: 5_600 }),
        RUN.steps[3],
      ],
      events: RUN.events.slice(0, 1),
    },
  },
};
