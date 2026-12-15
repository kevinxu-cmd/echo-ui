import type { Meta, StoryObj } from "@storybook/react-vite";

import { EdgeComet } from "./edge-comet";

const WIRE = "M 20 80 C 160 80, 200 20, 340 20";

const meta = {
  title: "Features/Workflow/EdgeComet",
  component: EdgeComet,
  args: { d: WIRE, id: "e1", zoom: 1, className: "text-[var(--accent-blue)]" },
  render: (args) => (
    <svg width={360} height={100} viewBox="0 0 360 100" className="overflow-visible">
      <path d={args.d} fill="none" stroke="var(--border-strong)" strokeWidth={1.5} />
      <EdgeComet {...args} />
    </svg>
  ),
} satisfies Meta<typeof EdgeComet>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The comet that runs along a live wire toward the step it feeds; it stays off when reduced motion is on. */
export const Default: Story = {};
