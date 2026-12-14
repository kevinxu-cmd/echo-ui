import type { Meta, StoryObj } from "@storybook/react-vite";

import { Spinner } from "./spinner";

const meta = {
  title: "Atoms/Spinner",
  component: Spinner,
  args: { className: "size-6 text-[var(--text-primary)]" },
} satisfies Meta<typeof Spinner>;
export default meta;

type Story = StoryObj<typeof meta>;

/** At 24px, in the primary text color. */
export const Default: Story = {};

/** Sized with `size-4`, `size-6`, `size-8`, and `size-12`. */
export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-4 text-[var(--text-primary)]">
      <Spinner className="size-4" />
      <Spinner className="size-6" />
      <Spinner className="size-8" />
      <Spinner className="size-12" />
    </div>
  ),
};

/** The spinner draws in `currentColor`, so a text color class sets its color. */
export const Colors: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      <Spinner className="size-6 text-[var(--text-primary)]" />
      <Spinner className="size-6 text-[var(--accent-blue)]" />
      <Spinner className="size-6 text-[var(--accent-green)]" />
      <Spinner className="size-6 text-[var(--accent-red)]" />
    </div>
  ),
};
