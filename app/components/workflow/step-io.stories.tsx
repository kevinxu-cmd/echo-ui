import type { Meta, StoryObj } from "@storybook/react-vite";

import type { RunStepAction, RunStepDetail } from "~/lib/workflows.mappers";
import { DataBlock, StatusChip, StepIO, ToolCallList } from "./step-io";

const STARTED = Date.UTC(2026, 8, 24, 6, 0, 0);

const STEP: RunStepDetail = {
  id: "s1",
  nodeId: "n-review",
  nodeType: "agent",
  agentId: "agent-1",
  agentName: "Contract reviewer",
  status: "succeeded",
  inputData:
    "Review the attached MSA with Northwind and flag any clause that departs from our standard terms.",
  outputData: [
    "Two clauses depart from the standard terms:",
    "",
    "1. Indemnity (9.2) is one-way, in the vendor's favor.",
    "2. Liability (11.1) is capped at 12 months of fees, below the standard 24.",
  ].join("\n"),
  model: "claude-opus-5",
  routedTo: null,
  loopIndex: null,
  attempt: 1,
  error: null,
  tokenUsage: { promptTokens: 4210, completionTokens: 318 },
  cost: 0.0421,
  driftScore: null,
  driftFsmState: null,
  startedAt: STARTED,
  completedAt: STARTED + 9_120,
  durationMs: 9_120,
};

const TOOL_CALLS: RunStepAction[] = [
  {
    id: "act-1",
    stepId: "s1",
    nodeId: "n-review",
    sequence: 1,
    toolName: "google_drive.get_file",
    callId: "call_1",
    status: "succeeded",
    arguments: '{"fileId":"1AbC"}',
    output: '{"name":"MSA - Northwind 2026.pdf","bytes":481203}',
    error: null,
    argumentsTruncated: false,
    outputTruncated: false,
    createdAt: STARTED + 2_000,
  },
  {
    id: "act-2",
    stepId: "s1",
    nodeId: "n-review",
    sequence: 2,
    toolName: "slack.post_message",
    callId: "call_2",
    status: "failed",
    arguments: '{"channel":"#legal","text":"Flagged clause 9.2"}',
    output: null,
    error: "channel_not_found",
    argumentsTruncated: false,
    outputTruncated: false,
    createdAt: STARTED + 6_000,
  },
];

const APPROVAL: RunStepDetail = {
  ...STEP,
  id: "s2",
  nodeId: "n-approval",
  nodeType: "checkpoint",
  agentId: null,
  agentName: null,
  inputData: STEP.outputData,
  outputData: JSON.stringify({
    decision: "approved",
    comment: "Fine for this vendor.",
    decided_by: "user-1",
  }),
  model: null,
  tokenUsage: null,
  cost: null,
  completedAt: STARTED + 47 * 60_000,
  durationMs: 47 * 60_000,
};

const LONG_OUTPUT = JSON.stringify(
  {
    clauses: Array.from({ length: 12 }, (_, i) => ({
      number: `9.${i + 1}`,
      text: "The Supplier shall indemnify the Customer against all losses arising from a breach of this Agreement.",
    })),
  },
  null,
  2,
);

const meta = {
  title: "Features/Workflow/StepIO",
  component: StepIO,
  // The product shows steps without the header, in the panel of a step
  // selected in a run, so that is the default here.
  args: { step: STEP, showHeader: false, showPayloads: true },
  argTypes: {
    step: { control: false },
    actions: { control: false },
    children: { control: false },
    runCreator: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="max-w-[480px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StepIO>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * An agent step, as the panel for a step in a run shows it: the model, the
 * number of tool calls, the status, the time, tokens, and cost, then the
 * message the agent received, its output, and each tool call. Click a block's
 * label to collapse it.
 */
export const Default: Story = {
  render: () => <StepIO step={STEP} showHeader={false} actions={TOOL_CALLS} />,
};

/** With the header, the step also shows its icon, its name, its type, and the agent that ran it. */
export const WithHeader: Story = {
  name: "With the header",
  args: { showHeader: true, label: "Review contract" },
};

/** A failed step shows its error above the input. */
export const Failed: Story = {
  args: {
    step: {
      ...STEP,
      status: "failed",
      outputData: null,
      error: "The model returned invalid JSON after 3 attempts.",
      attempt: 3,
    },
  },
};

/** A step still running has no output, time, or tokens yet. */
export const Running: Story = {
  args: {
    step: {
      ...STEP,
      status: "running",
      outputData: null,
      tokenUsage: null,
      cost: null,
      completedAt: null,
      durationMs: null,
    },
  },
};

/**
 * An approval step shows what it asked someone to review, their decision, who
 * made it, and their comment.
 */
export const Approval: Story = {
  name: "Approval step",
  args: {
    step: APPROVAL,
    runCreator: { createdBy: "user-1", createdByName: "Jordan Reyes" },
  },
};

/** On a run that hides its inputs and outputs, a note says so, and tool calls show without their arguments and results. */
export const NoPayloads: Story = {
  name: "Inputs and outputs hidden",
  args: { showPayloads: false, actions: TOOL_CALLS },
};

/** `ToolCallList` shows a step's tool calls on their own: each tool, its status, and its arguments and result. */
export const ToolCalls: Story = {
  name: "Tool call list",
  render: () => <ToolCallList actions={TOOL_CALLS} />,
};

/**
 * `DataBlock` holds one input or output, with its length and a copy button. An
 * empty block starts collapsed, and a long one shows the start and a Show all
 * button.
 */
export const DataBlocks: Story = {
  name: "Data blocks",
  render: () => (
    <div className="flex flex-col gap-3">
      <DataBlock label="User message" value={STEP.inputData ?? ""} />
      <DataBlock label="Output" value={STEP.outputData ?? ""} meta="318 tokens" />
      <DataBlock label="Output" value="" />
      <DataBlock label="Output" value={LONG_OUTPUT} />
    </div>
  ),
};

/**
 * `StatusChip` shows a step's or a run's status: first the states of a step
 * still in progress, where pending and running spin, then the states it can
 * finish in.
 */
export const StatusChips: Story = {
  name: "Status chips",
  render: () => (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <StatusChip status="pending" />
        <StatusChip status="running" />
        <StatusChip status="waiting" />
      </div>
      <div className="flex items-center gap-2">
        <StatusChip status="succeeded" />
        <StatusChip status="failed" />
        <StatusChip status="cancelled" />
        <StatusChip status="rejected" />
      </div>
    </div>
  ),
};
