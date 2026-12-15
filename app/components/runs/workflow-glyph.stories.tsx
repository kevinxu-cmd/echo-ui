import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowGlyph } from "./workflow-glyph";

const meta = {
  title: "Features/Runs/WorkflowGlyph",
  component: WorkflowGlyph,
} satisfies Meta<typeof WorkflowGlyph>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The workflow tile that leads a run row, beside the workflow's name. */
export const InARow: Story = {
  render: () => (
    <div className="flex items-center gap-2.5">
      <WorkflowGlyph />
      <span className="text-body font-medium text-[var(--text-primary)]">Invoice intake</span>
    </div>
  ),
};
