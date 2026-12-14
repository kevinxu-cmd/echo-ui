import type { Meta, StoryObj } from "@storybook/react-vite";

import { PINNED_BADGE_CLASS, PinnedMark } from "./pinned-mark";

const meta = {
  title: "Atoms/PinnedMark",
  component: PinnedMark,
  args: { variant: "muted" },
  argTypes: { variant: { control: "inline-radio", options: ["muted", "accent"] } },
} satisfies Meta<typeof PinnedMark>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** `muted` sits inline beside a title; `accent` is the orange, tilted pin. */
export const Variants: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      <PinnedMark />
      <PinnedMark variant="accent" />
    </div>
  ),
};

/** On a card, the accent pin sits in a round badge on the top-right corner. */
export const OnACard: Story = {
  name: "On a card",
  render: () => (
    <div className="relative w-[200px] rounded-[12px] border border-solid border-border-default bg-[var(--bg-primary)] p-4 text-small">
      Contract reviewer
      <PinnedMark variant="accent" className={PINNED_BADGE_CLASS} />
    </div>
  ),
};
