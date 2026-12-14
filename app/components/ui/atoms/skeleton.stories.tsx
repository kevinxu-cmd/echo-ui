import type { Meta, StoryObj } from "@storybook/react-vite";

import { Skeleton } from "./skeleton";

const meta = {
  title: "Atoms/Skeleton",
  component: Skeleton,
  args: { shape: "line", pulse: true },
  argTypes: {
    shape: { control: "inline-radio", options: ["line", "block", "circle"] },
    pulse: { control: "boolean" },
  },
  decorators: [
    (Story) => (
      <div className="w-[320px] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Skeleton>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

function Gallery() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="w-16" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-4 w-32" />
      </div>
      <Skeleton shape="block" height={54} />
      <div className="flex items-center gap-3">
        <Skeleton shape="circle" />
        <Skeleton shape="circle" width={24} />
        <Skeleton className="h-5 w-24 rounded-full" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton pulse={false} className="h-6 w-20 rounded-[6px]" />
        <Skeleton pulse={false} shape="block" height={15} className="rounded-[2px]" />
      </div>
    </div>
  );
}

/** Lines, a block, circles and a pill, then two static ghosts (no pulse). */
export const Shapes: Story = { render: () => <Gallery /> };

export const ShapesDark: Story = { render: () => <Gallery />, globals: { theme: "dark" } };

/**
 * The loading pattern: the region says it is busy, the bones stay hidden.
 * Swap the bones for content and drop `aria-busy` in the same render.
 */
export const LoadingRegion: Story = {
  render: () => (
    <section
      aria-busy="true"
      aria-label="Run overview"
      className="flex flex-col gap-2 rounded-[12px] border border-solid border-[var(--border-subtle)] p-4"
    >
      <Skeleton className="h-5 w-24 rounded-full" />
      <Skeleton className="w-16" />
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-4 w-32" />
    </section>
  ),
};
