import type { Meta, StoryObj } from "@storybook/react-vite";

import { Textarea } from "./textarea";

const meta = {
  title: "Atoms/Textarea",
  component: Textarea,
  args: { placeholder: "Describe what this agent should do..." },
  argTypes: {
    invalid: { control: "boolean" },
    disabled: { control: "boolean" },
  },
  decorators: [
    (Story) => (
      <div className="w-[360px] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Textarea>;
export default meta;

type Story = StoryObj<typeof meta>;

// The docs have no controls panel, and States already shows the default.
export const Playground: Story = { tags: ["!docs"] };

/** Empty with a placeholder, filled, invalid, and disabled. */
export const States: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <Textarea placeholder="Describe what this agent should do..." aria-label="Description" />
      <Textarea defaultValue={"Answers billing questions and\nroutes refunds to a person."} aria-label="Description" />
      <Textarea invalid defaultValue="Too short" aria-label="Description" />
      <Textarea disabled placeholder="Describe what this agent should do..." aria-label="Description" />
    </div>
  ),
};

// Invalid, Disabled, and FocusRing are single states for the Storybook
// workbench. States shows the first two in the docs, and FocusRing's autofocus
// would pull the reader's focus into the preview.
export const Invalid: Story = { tags: ["!docs"], args: { invalid: true, defaultValue: "This value is invalid" } };

export const Disabled: Story = { tags: ["!docs"], args: { disabled: true, placeholder: "Disabled" } };

export const FocusRing: Story = {
  tags: ["!docs"],
  args: { autoFocus: true, defaultValue: "Autofocused - shows the Echo focus ring" },
};
