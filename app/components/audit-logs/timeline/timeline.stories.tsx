import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";

import { RunTimelinePanel } from "~/components/audit-logs/run-timeline-panel";
import type { RunEvent, RunStepAction, RunStepDetail, RunSummary } from "~/lib/workflows.mappers";

const T0 = new Date(2026, 8, 1, 11, 58, 12).getTime();

function step(over: Partial<RunStepDetail> & { id: string }): RunStepDetail {
  return {
    nodeId: over.id,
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
    startedAt: null,
    completedAt: null,
    durationMs: null,
    ...over,
  };
}

function timed(
  id: string,
  from: number,
  to: number,
  over: Partial<RunStepDetail> = {},
): RunStepDetail {
  return step({ id, startedAt: T0 + from, completedAt: T0 + to, durationMs: to - from, ...over });
}

const RUN: RunSummary = {
  id: "run-1",
  workflowId: "wf-1",
  workflowName: "Support escalation",
  runNumber: 12,
  versionNumber: 3,
  sourceDraftId: null,
  sourceDraftVersionId: null,
  status: "succeeded",
  triggerType: "manual",
  input: null,
  nodeCount: 5,
  succeededCount: 5,
  failedCount: 0,
  durationMs: 9_400,
  totalTokens: 1200,
  totalCost: 0.004,
  createdBy: "u1",
  createdByName: "Sam Ortega",
  createdAt: T0,
  startedAt: T0,
  completedAt: T0 + 9_400,
};

const NAMES = new Map([
  ["classify", "Classify ticket"],
  ["lookup", "Look up the order"],
  ["policy", "Check refund policy"],
  ["draft", "Draft reply"],
  ["notify", "Notify owner"],
  ["gate", "Manager approval"],
  ["retry", "Retry carrier lookup"],
]);

const withCard: Decorator = (Story) => (
  <div className="max-w-[1040px] overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
    <Story />
  </div>
);

const meta = {
  title: "Features/Logs/RunTimeline",
  component: RunTimelinePanel,
  decorators: [withCard],
  args: { run: RUN, steps: [], nodeNames: NAMES, loading: false, error: null, loadedAtMs: T0, timeZone: "UTC" },
} satisfies Meta<typeof RunTimelinePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Succeeded: Story = {
  args: {
    steps: [
      timed("classify", 0, 2_600),
      timed("lookup", 2_600, 3_000),
      timed("policy", 2_600, 5_900),
      timed("draft", 5_900, 9_100),
      timed("notify", 9_100, 9_400),
    ],
  },
};

export const FailedWithRetries: Story = {
  args: {
    run: { ...RUN, status: "failed", failedCount: 1, succeededCount: 2 },
    steps: [
      timed("classify", 0, 1_800),
      timed("r0", 1_800, 3_400, { nodeId: "retry", loopIndex: 0 }),
      timed("r1", 3_400, 5_200, { nodeId: "retry", loopIndex: 1 }),
      timed("r2", 5_200, 9_400, { nodeId: "retry", loopIndex: 2, status: "failed" }),
      step({ id: "notify", status: "cancelled" }),
    ],
  },
};

export const CompressedWait: Story = {
  args: {
    run: { ...RUN, durationMs: 262_000, completedAt: T0 + 262_000 },
    steps: [
      timed("classify", 0, 3_200),
      timed("policy", 3_200, 6_600),
      timed("gate", 6_600, 258_600, { nodeType: "checkpoint" }),
      timed("draft", 258_600, 261_400),
      timed("notify", 261_400, 262_000),
    ],
  },
};

function event(id: string, kind: string, at: number, over: Partial<RunEvent> = {}): RunEvent {
  return {
    id,
    kind,
    actorId: null,
    actorName: null,
    nodeId: null,
    meta: {},
    createdAt: T0 + at,
    ...over,
  };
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

export const WithRecords: Story = {
  args: {
    run: { ...RUN, status: "cancelled", durationMs: 31_000, completedAt: T0 + 31_000 },
    steps: [
      timed("classify", 0, 4_200),
      timed("lookup", 4_200, 13_800, { attempt: 2 }),
      timed("gate", 13_800, 22_000, { nodeType: "checkpoint" }),
      timed("draft", 22_000, 31_000, { status: "cancelled" }),
    ],
    actions: [
      toolCall("t1", "classify", "search_tickets", 4_200),
      toolCall("t2", "lookup", "get_order", 13_800),
      toolCall("t3", "lookup", "get_shipment", 13_800),
      toolCall("t4", "lookup", "get_carrier_status", 13_800),
    ],
    events: [
      event("e0", "run_enqueued", 0, { actorName: "Sam Ortega" }),
      event("e1", "step_attempt_failed", 8_100, { nodeId: "lookup", meta: { attempt: 1 } }),
      event("e2", "checkpoint_decision", 21_900, {
        nodeId: "gate",
        actorName: "Dana Whitfield",
        meta: { decision: "approved", comment: "Within the refund window." },
      }),
      event("e3", "run_cancelled", 30_900, { actorName: "Sam Ortega" }),
    ],
  },
};

export const InFlight: Story = {
  args: {
    run: { ...RUN, status: "running", completedAt: null, durationMs: null },
    nowMs: T0 + 12_400,
    steps: [
      timed("classify", 0, 2_600),
      timed("policy", 2_600, 5_900),
      step({ id: "draft", status: "running", startedAt: T0 + 5_900 }),
      step({ id: "notify", status: "pending" }),
    ],
  },
};

export const ManySteps: Story = {
  args: {
    run: { ...RUN, nodeCount: 9, durationMs: 10_400, completedAt: T0 + 10_400 },
    steps: Array.from({ length: 9 }, (_, i) =>
      timed(`s${i}`, i * 1_000, i * 1_000 + 1_400, {
        status: i === 6 ? "rejected" : "succeeded",
      }),
    ),
    nodeNames: new Map(Array.from({ length: 9 }, (_, i) => [`s${i}`, `Step ${i + 1}`])),
  },
};

export const Loading: Story = { args: { loading: true } };
