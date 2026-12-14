import type { Meta, StoryObj } from "@storybook/react-vite";

import { EchoStatePill } from "./echo-state-pill";

const meta = {
  title: "Features/Logs/EchoStatePill",
  component: EchoStatePill,
  args: { state: "stable" },
} satisfies Meta<typeof EchoStatePill>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Every state, each in its own colors. */
export const States: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <EchoStatePill state="stable" />
      <EchoStatePill state="mildDrift" />
      <EchoStatePill state="moderateDrift" />
      <EchoStatePill state="severeDrift" />
      <EchoStatePill state="assistantRefusal" />
    </div>
  ),
};

/** `label` puts other text in the state's colors, such as a count of rounds. */
export const WithLabel: Story = {
  args: { state: "mildDrift", label: "4 drift" },
};
