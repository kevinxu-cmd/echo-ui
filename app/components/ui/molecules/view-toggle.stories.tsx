import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { ViewToggle, type ViewToggleValue } from "./view-toggle";

const meta = {
  title: "Molecules/ViewToggle",
  component: ViewToggle,
  argTypes: {
    size: { control: "inline-radio", options: ["sm", "md"] },
    value: { control: false },
    onValueChange: { control: false },
  },
  // The toggle sits in a toolbar row, which sizes it to its two buttons; on
  // its own in a block it would stretch across the whole frame.
  decorators: [
    (Story) => (
      <div className="flex">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ViewToggle>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The default `md` size. Click an option to switch layouts. */
export const Default: Story = {
  args: { value: "grid", onValueChange: () => {} },
  render: function DefaultStory() {
    const [view, setView] = useState<ViewToggleValue>("grid");
    return <ViewToggle value={view} onValueChange={setView} />;
  },
};

/** `sm`, for 32px toolbars. */
export const Small: Story = {
  args: { value: "grid", onValueChange: () => {}, size: "sm" },
  render: function SmallStory() {
    const [view, setView] = useState<ViewToggleValue>("grid");
    return <ViewToggle value={view} onValueChange={setView} size="sm" />;
  },
};
