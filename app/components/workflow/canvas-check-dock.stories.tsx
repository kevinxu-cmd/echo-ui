import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowCheckDock } from "./canvas-check-dock";

// The canvas's dotted surface, so the dock reads as floating over it.
const CANVAS_STYLE = {
  backgroundColor: "var(--bg-primary)",
  backgroundImage:
    "radial-gradient(circle, color-mix(in srgb, var(--text-disabled) 28%, transparent) 1px, transparent 1px)",
  backgroundSize: "16px 16px",
} as const;

const meta = {
  title: "Features/Workflow/CheckDock",
  component: WorkflowCheckDock,
  args: { onCheck: () => {}, checkBusy: false },
  decorators: [
    // The bottom of the canvas, where the dock floats; the room above it is
    // where the check's verdict appears, and the button's tooltip opens to
    // its right. The minimum width keeps the Overview card from shrinking the
    // canvas to the button, and leaves room for the tooltip.
    (Story) => (
      <div
        className="flex h-[128px] min-w-[360px] items-end justify-center rounded-[12px] border border-solid border-[var(--border-subtle)] pb-3"
        style={CANVAS_STYLE}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkflowCheckDock>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The check button at the bottom center of the workflow canvas. Hover it to
 * read its label, Check workflow, and click it to check the workflow for
 * problems before you run it. The verdict appears just above the button.
 */
export const Default: Story = {};

/** While a check runs, the button shows a spinner and cannot be clicked again. */
export const Checking: Story = {
  args: { checkBusy: true },
};
