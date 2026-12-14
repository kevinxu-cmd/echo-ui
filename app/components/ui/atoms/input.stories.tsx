import type { Meta, StoryObj } from "@storybook/react-vite";

import { Input } from "./input";

const meta = {
  title: "Atoms/Input",
  component: Input,
  args: { placeholder: "you@example.com" },
  argTypes: {
    size: { control: "inline-radio", options: ["sm", "md"] },
    invalid: { control: "boolean" },
    disabled: { control: "boolean" },
  },
  decorators: [
    (Story) => (
      <div className="w-[280px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Input>;
export default meta;

type Story = StoryObj<typeof meta>;

// The docs have no controls panel, and States already shows the default.
export const Playground: Story = { tags: ["!docs"] };

/** `sm` (32px) and `md` (36px, the default). */
export const Sizes: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <Input size="sm" placeholder="Small" aria-label="Small field" />
      <Input size="md" placeholder="Medium" aria-label="Medium field" />
    </div>
  ),
};

/** Empty with a placeholder, filled, invalid, and disabled. */
export const States: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <Input placeholder="you@example.com" aria-label="Email" />
      <Input defaultValue="jordan.reyes@example.com" aria-label="Email" />
      <Input invalid defaultValue="not-an-email" aria-label="Email" />
      <Input disabled placeholder="you@example.com" aria-label="Email" />
    </div>
  ),
};

// Invalid, Disabled, and FocusRing are single states for the Storybook
// workbench. States shows the first two in the docs, and FocusRing's autofocus
// would pull the reader's focus into the preview.
export const Invalid: Story = { tags: ["!docs"], args: { invalid: true, defaultValue: "not-an-email" } };

export const Disabled: Story = { tags: ["!docs"], args: { disabled: true, placeholder: "Disabled" } };

export const FocusRing: Story = {
  tags: ["!docs"],
  args: { autoFocus: true, defaultValue: "Autofocused - shows the Echo focus ring" },
};
