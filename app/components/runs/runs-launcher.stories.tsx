import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { RunsLauncher } from "./runs-launcher";

const WORKFLOWS = [
  { id: "w1", name: "Price & Stock Watch", triggerKinds: ["cron"] },
  { id: "w2", name: "Support escalation", triggerKinds: ["webhook"] },
  { id: "w3", name: "Store Knowledge Sync", triggerKinds: ["cron"] },
  { id: "w4", name: "Invoice reconciliation", triggerKinds: ["manual"] },
  { id: "w5", name: "Customer notice", triggerKinds: ["api"] },
];

const LONG_NAME_WORKFLOW = {
  id: "w1",
  name: "Quarterly supplier price reconciliation and stock level alignment sweep",
  triggerKinds: ["cron"],
};

const meta = {
  title: "Features/Runs/RunsLauncher",
  component: RunsLauncher,
  args: { workflows: WORKFLOWS, selected: null, busy: false, onSelect: () => {}, onRun: () => {} },
  argTypes: {
    selected: { control: false },
    onSelect: { control: false },
    onRun: { control: false },
  },
  // The caller owns the choice: it keeps the picked workflow and passes it back
  // as `selected`. `args.selected` is where each story starts.
  render: function PickAndRun(args) {
    const [selected, setSelected] = useState(args.selected);
    return (
      <RunsLauncher
        {...args}
        selected={selected}
        onSelect={(id) => setSelected(args.workflows.find((workflow) => workflow.id === id) ?? null)}
      />
    );
  },
} satisfies Meta<typeof RunsLauncher>;
export default meta;

type Story = StoryObj<typeof meta>;

/** No workflow chosen yet, so Run now is disabled. Click the picker to choose one. */
export const NothingChosen: Story = { parameters: { docs: { story: { height: 272 } } } };

/** A workflow chosen, shown with its trigger's icon, and Run now enabled. */
export const WorkflowChosen: Story = {
  parameters: { docs: { story: { height: 272 } } },
  args: { selected: WORKFLOWS[1] },
};

/** While the run starts, the button reads Starting… and is disabled. */
export const Busy: Story = {
  parameters: { docs: { story: { height: 272 } } },
  args: { selected: WORKFLOWS[1], busy: true },
};

/** With no workflows the viewer can run, the picker is disabled and says so. */
export const NoRunnableWorkflows: Story = { args: { workflows: [] } };

/** More than ten workflows: the menu adds a filter field, and the list scrolls. */
export const ManyWorkflows: Story = {
  parameters: { docs: { story: { height: 488 } } },
  args: {
    workflows: Array.from({ length: 24 }, (_, i) => ({
      id: `w${i}`,
      name: `Workflow ${i + 1}`,
      triggerKinds: [["cron", "webhook", "manual", "api"][i % 4]],
    })),
  },
};

/** A long workflow name truncates to fit the picker. */
export const LongWorkflowName: Story = {
  parameters: { docs: { story: { height: 144 } } },
  args: {
    selected: LONG_NAME_WORKFLOW,
    workflows: [LONG_NAME_WORKFLOW],
  },
};
