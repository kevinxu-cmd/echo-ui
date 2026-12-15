import type { Meta, StoryObj } from "@storybook/react-vite";

import type { RunDetail, RunStepDetail } from "~/lib/workflows.mappers";
import { RunSummary } from "./run-summary";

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
    startedAt: T0,
    completedAt: T0 + 1_000,
    durationMs: 1_000,
    ...over,
  };
}

const RUN: RunDetail = {
  id: "run-1",
  workflowId: "wf-1",
  workflowName: "Support escalation",
  runNumber: 12,
  versionId: "v-1",
  versionNumber: 4,
  sourceDraftId: null,
  sourceDraftVersionId: null,
  status: "succeeded",
  triggerType: "webhook",
  input: null,
  output: null,
  error: null,
  runError: null,
  durationMs: 21_000,
  totalTokens: 44_760,
  totalCost: 0.041,
  createdBy: "user-1",
  createdByName: "Dana Whitfield",
  createdAt: T0,
  startedAt: T0,
  completedAt: T0 + 21_000,
  steps: [
    step({ id: "plan", agentName: "Plan", durationMs: 3_000, tokenUsage: { promptTokens: 4_100, completionTokens: 960 } }),
    step({ id: "approve", nodeType: "checkpoint", durationMs: 9_000 }),
    step({ id: "write", agentName: "Write", durationMs: 8_500, tokenUsage: { promptTokens: 38_400, completionTokens: 1_300 }, cost: 0.03 }),
  ],
  events: [],
  actions: [],
};

const meta = {
  title: "Features/Logs/RunSummary",
  component: RunSummary,
  args: { run: RUN, nodeNames: new Map([["approve", "Manager approval"]]) },
  decorators: [
    (Story) => (
      <div className="w-[880px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RunSummary>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Which run this is and how it ended, its totals, and the steps that took the most. */
export const Succeeded: Story = {};

/** A run that failed. */
export const Failed: Story = {
  args: { run: { ...RUN, status: "failed", runError: { type: "timeout", message: "The Write step timed out after 60s.", sourceNodeId: "write" }, steps: RUN.steps.map((s) => (s.id === "write" ? { ...s, status: "failed" } : s)) } },
};
