import type { Meta, StoryObj } from "@storybook/react-vite";

import type { RunStepDetail } from "~/lib/workflows.mappers";
import { WorkflowInspectorRunIO } from "./run-io";

const STEP: RunStepDetail = {
  id: "step-2",
  nodeId: "extract-clauses",
  nodeType: "agent",
  agentId: "agent-1",
  agentName: "Extract clauses",
  status: "succeeded",
  inputData: JSON.stringify({ document: "MSA - Northwind 2026.pdf" }, null, 2),
  outputData: JSON.stringify({ clauses: ["9.2 indemnity", "11.1 liability cap"] }, null, 2),
  model: "claude-sonnet-5",
  routedTo: null,
  loopIndex: null,
  attempt: 1,
  error: null,
  tokenUsage: { promptTokens: 2100, completionTokens: 140 },
  cost: 0.012,
  driftScore: null,
  driftFsmState: null,
  startedAt: Date.UTC(2026, 8, 24, 6, 0, 0),
  completedAt: Date.UTC(2026, 8, 24, 6, 0, 7),
  durationMs: 7_000,
};

const meta = {
  title: "Features/Workflow/InspectorRunIO",
  component: WorkflowInspectorRunIO,
  args: { step: STEP },
  argTypes: { step: { control: false } },
  decorators: [
    // The bottom of a step's inspector, where the block sits under the
    // step's settings.
    (Story) => (
      <div className="w-[336px] overflow-hidden rounded-[12px] bg-[var(--bg-primary)] shadow-drawer">
        <p className="px-4 py-3 text-small text-[var(--text-muted)]">
          The step&apos;s settings sit here, above the run.
        </p>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkflowInspectorRunIO>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * A step that finished. The block shows the model that answered, the step's
 * status, how long it took, its tokens and cost, and what it received and
 * returned. Click a heading to collapse it, or the copy icon to copy it.
 */
export const Succeeded: Story = {
  render: () => <WorkflowInspectorRunIO step={STEP} />,
};

/** While the step runs, its status shows a spinner and there is no output yet. */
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

/** A step that failed shows its error above what it received. */
export const Failed: Story = {
  args: {
    step: { ...STEP, status: "failed", outputData: null, error: "The agent did not answer in time." },
  },
};

// A step with no execution in the run renders nothing at all, so there is
// nothing for the docs to show.
export const NoStep: Story = {
  tags: ["!docs"],
  args: { step: null },
};
