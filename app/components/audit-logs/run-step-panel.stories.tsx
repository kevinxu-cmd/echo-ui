import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";

import type { RunStepDetail } from "~/lib/workflows.mappers";
import { RunStepPanel } from "./run-step-panel";

const T0 = new Date(2026, 8, 1, 11, 58, 12).getTime();

function step(over: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "step-2",
    nodeId: "triage",
    nodeType: "agent",
    agentId: "agent-1",
    agentName: "Support Triage",
    status: "succeeded",
    inputData: JSON.stringify(
      { ticket: 8812, customer: "acme-ops", body: "Package arrived damaged, want a refund." },
      null,
      2,
    ),
    outputData: JSON.stringify(
      { verdict: "refund", confidence: 0.82, notes: "Within the 30-day window." },
      null,
      2,
    ),
    model: "claude-sonnet-5",
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: { promptTokens: 1240, completionTokens: 318 },
    cost: 0.0123,
    driftScore: null,
    driftFsmState: null,
    startedAt: T0,
    completedAt: T0 + 4200,
    durationMs: 4200,
    ...over,
  };
}

const withHost: Decorator = (Story) => (
  <div className="relative h-[760px] w-full overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
    <div className="p-6 text-body text-[var(--text-muted)]">
      The run audit table sits here, dimmed by the panel's scrim.
    </div>
    <Story />
  </div>
);

const meta = {
  title: "Features/Logs/RunStepPanel",
  component: RunStepPanel,
  decorators: [withHost],
  parameters: {
    layout: "fullscreen",
    router: { initialEntries: ["/audit-logs/workflows/run/run-1"] },
  },
  args: {
    open: true,
    timeZone: "UTC",
    position: 2,
    total: 5,
    canWrite: true,
    hasPrevious: true,
    hasNext: true,
    onClose: () => {},
    onPrevious: () => {},
    onNext: () => {},
  },
  argTypes: { step: { control: false } },
} satisfies Meta<typeof RunStepPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** An agent step: its status, what went in and came out, and links to edit its node and agent. */
export const AgentStep: Story = {
  args: {
    step: step(),
    editLinks: {
      node: "/workflow/wf-1?edit=1&node=triage",
      agent: "/agent-library/agent-1?edit=1",
    },
  },
};

/** The first step, with nothing before it to step back to. */
export const FirstStep: Story = {
  args: {
    step: step(),
    position: 1,
    hasPrevious: false,
  },
};

/** An approval step: who decided, what they chose, and their comment. */
export const Checkpoint: Story = {
  args: {
    step: step({
      nodeId: "approve-refund",
      nodeType: "checkpoint",
      agentName: null,
      status: "succeeded",
      model: null,
      tokenUsage: null,
      cost: null,
      durationMs: 46 * 60 * 1000,
      outputData: JSON.stringify(
        {
          decision: "approved",
          decided_by: "Dana Okafor",
          comment: "Refund is within policy; the damage photos are on the ticket.",
        },
        null,
        2,
      ),
    }),
  },
};

/** A step that ran on a second attempt: the tool calls it made, and the attempt that failed. */
export const WithToolCalls: Story = {
  args: {
    step: step({ attempt: 2 }),
    records: {
      decision: null,
      failedAttempts: [
        {
          id: "event:e1",
          kind: "attempt",
          atMs: T0 + 1_100,
          nodeId: "triage",
          stepId: null,
          label: "attempt 1 failed",
          actor: null,
          note: "TimeoutError: order service did not answer within 10s",
          tone: "error",
        },
      ],
      actions: [
        {
          id: "t1",
          stepId: "step-2",
          nodeId: "triage",
          sequence: 0,
          toolName: "get_order",
          callId: "call_8f2c",
          status: "succeeded",
          arguments: JSON.stringify({ ticket: 8812 }, null, 2),
          output: JSON.stringify({ order: "A-2291", delivered: "2026-08-28" }, null, 2),
          error: null,
          argumentsTruncated: false,
          outputTruncated: false,
          createdAt: T0 + 4_200,
        },
        {
          id: "t2",
          stepId: "step-2",
          nodeId: "triage",
          sequence: 1,
          toolName: "get_refund_policy",
          callId: "call_a41d",
          status: "no_output",
          arguments: JSON.stringify({ region: "US" }, null, 2),
          output: null,
          error: null,
          argumentsTruncated: false,
          outputTruncated: false,
          createdAt: T0 + 4_200,
        },
      ],
    },
  },
};

/** A step that failed on its last attempt, with the error. */
export const Failed: Story = {
  args: {
    step: step({
      status: "failed",
      attempt: 3,
      error: "TimeoutError: upstream store API did not answer within 30s",
      outputData: null,
      completedAt: T0 + 30_000,
      durationMs: 30_000,
    }),
  },
};

/** For a reader who cannot edit the workflow: the inputs and outputs stay hidden. */
export const Redacted: Story = {
  args: { canWrite: false, step: step({ inputData: null, outputData: null }) },
};
