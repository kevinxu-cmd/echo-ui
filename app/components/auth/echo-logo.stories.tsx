import type { Meta, StoryObj } from "@storybook/react-vite";

import { EchoLogo } from "./echo-logo";

const meta = {
  title: "Features/Auth/EchoLogo",
  component: EchoLogo,
  argTypes: {
    height: { control: { type: "range", min: 16, max: 96, step: 2 } },
  },
} satisfies Meta<typeof EchoLogo>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The logo at its default height of 30 pixels. The dot and the wordmark take the theme's text color, and the arc stays orange. */
export const Default: Story = {};

/** Set `height` to size the logo; its width follows. */
export const Heights: Story = {
  name: "Sizes",
  render: () => (
    <div className="flex flex-col items-start gap-6">
      <EchoLogo height={20} />
      <EchoLogo height={30} />
      <EchoLogo height={48} />
    </div>
  ),
};
