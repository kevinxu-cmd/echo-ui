import type { Meta, StoryObj } from "@storybook/react-vite";

import { RunNodeInspector } from "./run-node-inspector";
import { T0, step } from "./run-story-fixtures";

const EXECUTION = step({
  id: "s1",
  nodeId: "triage",
  nodeType: "agent",
  agentName: "Support Triage",
  status: "succeeded",
  model: "anthropic/claude-sonnet-5",
  inputData: JSON.stringify({ ticket: 8812, message: "Where is my refund for order 8812?" }, null, 2),
  outputData: "Refund fits policy: under $200, ordered 12 days ago. Route to approval.",
  tokenUsage: { promptTokens: 1_204, completionTokens: 96 },
  cost: 0.0041,
  startedAt: T0,
  completedAt: T0 + 1_800,
  durationMs: 1_800,
});

const meta = {
  title: "Features/Workflow/Run/RunNodeInspector",
  component: RunNodeInspector,
  args: {
    runId: "run-12",
    nodeId: "triage",
    nodeLabel: "Support Triage",
    nodeType: "agent",
    agentName: "Support Triage",
    executions: [EXECUTION],
    runCreator: { createdBy: "user-1", createdByName: "Org Admin" },
    dataFlow: {
      upstream: [{ id: "t1", label: "Schedule", executed: true }],
      downstream: [{ id: "review", label: "Approve refund", executed: true }],
    },
    onSelectNode: () => {},
  },
  decorators: [
    (Story) => (
      <div className="w-[400px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RunNodeInspector>;
export default meta;

type Story = StoryObj<typeof meta>;

/** One step of a run: what went in, what came out, the model, tokens, and time. */
export const Succeeded: Story = {};

/** A step that failed. */
export const Failed: Story = {
  args: { executions: [{ ...EXECUTION, status: "failed", outputData: null, error: "The model timed out after 60 seconds.", attempt: 3 }] },
};

/** For someone who may see the run but not its payloads. */
export const PayloadsHidden: Story = { args: { showPayloads: false } };
