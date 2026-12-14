import type { Meta, StoryObj } from "@storybook/react-vite";

import { OverlayScrollArea } from "./overlay-scroll-area";

function Sections({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <section key={i} className="border-b border-solid border-[var(--color-border-subtle)] px-4 py-5">
          <p className="text-small text-[var(--text-secondary)]">Section {i + 1}</p>
        </section>
      ))}
    </>
  );
}

const meta = {
  title: "Atoms/OverlayScrollArea",
  component: OverlayScrollArea,
  args: { fade: false, viewportClassName: "flex flex-col", children: <Sections count={12} /> },
  argTypes: { fade: { control: "boolean" } },
  decorators: [
    (Story) => (
      <div className="flex h-[360px] w-[320px] flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-default)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof OverlayScrollArea>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Hover the panel: the thumb floats over the dividers, which run to the edge. */
export const Playground: Story = {};

export const WithFade: Story = { args: { fade: true } };

/** Content that fits draws no thumb. */
export const NoOverflow: Story = { args: { children: <Sections count={3} /> } };
