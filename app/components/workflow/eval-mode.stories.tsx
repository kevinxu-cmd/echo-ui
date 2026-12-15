import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowEvalMode } from "./eval-mode";

const meta = {
  title: "Features/Workflow/WorkflowEvalMode",
  component: WorkflowEvalMode,
  decorators: [
    (Story) => (
      <div className="flex h-[320px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkflowEvalMode>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The Eval tab's empty state, in the slot the canvas fills in the editor. */
export const Default: Story = {};
