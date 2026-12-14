import type { Meta, StoryObj } from "@storybook/react-vite";

import { Portal } from "./portal";

const meta = {
  title: "Atoms/Portal",
  component: Portal,
  args: { children: null },
  argTypes: { children: { control: false } },
} satisfies Meta<typeof Portal>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The frame clips what is inside it, and the note is written inside the
 * frame. Because the note renders through a `Portal`, it lands on the page
 * body instead and shows whole.
 */
export const EscapesClipping: Story = {
  name: "Escapes a clipping container",
  render: () => (
    <div className="h-[72px] w-[240px] overflow-hidden rounded-[12px] border border-solid border-border-default p-3 text-small text-[var(--text-secondary)]">
      This frame clips its content.
      <Portal>
        <div className="fixed left-[96px] top-[72px] rounded-[8px] border border-solid border-border-subtle bg-[var(--bg-secondary)] px-3 py-2 text-small text-[var(--text-primary)] shadow-elevation-1">
          Rendered through a portal, so it is not clipped.
        </div>
      </Portal>
    </div>
  ),
};
