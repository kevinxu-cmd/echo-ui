import type { Meta, StoryObj } from "@storybook/react-vite";

import type { RunStepDetail } from "~/lib/workflows.mappers";
import { WorkflowHumanInspectorPanel } from "./human-inspector";

function Drawer({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-[380px] flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      {children}
    </div>
  );
}

const APPROVAL: RunStepDetail = {
  id: "step-3",
  nodeId: "manager-approval",
  nodeType: "checkpoint",
  agentId: null,
  agentName: null,
  status: "waiting",
  inputData: JSON.stringify({ refund: "$184.00", order: "8812", reason: "Arrived damaged" }, null, 2),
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
  startedAt: Date.UTC(2026, 8, 24, 6, 0, 7),
  completedAt: null,
  durationMs: null,
};

const meta = {
  title: "Features/Workflow/Inspectors/HumanInspector",
  component: WorkflowHumanInspectorPanel,
  decorators: [
    (Story) => (
      <Drawer>
        <div className="h-[520px]">
          <Story />
        </div>
      </Drawer>
    ),
  ],
} satisfies Meta<typeof WorkflowHumanInspectorPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A human-approval node in the editor, before any run. */
export const Default: Story = {};

/** During a run, waiting on the approver, with what the step received. */
export const Waiting: Story = { args: { runStep: APPROVAL, nodeLabels: { "manager-approval": "Manager approval" } } };
