import type { Meta, StoryObj } from "@storybook/react-vite";

import { SsoButton } from "./auth-primitives";
import { GithubIcon, GoogleIcon, MicrosoftIcon } from "./brand-icons";

const meta = {
  title: "Features/Auth/BrandIcons",
  component: GoogleIcon,
  args: { size: 24 },
  argTypes: {
    size: { control: { type: "range", min: 12, max: 48, step: 2 } },
  },
} satisfies Meta<typeof GoogleIcon>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The three marks at their default size of 24 pixels. */
export const All: Story = {
  name: "Provider marks",
  render: () => (
    <div className="flex items-center gap-6 text-[var(--text-primary)]">
      <GoogleIcon />
      <MicrosoftIcon />
      <GithubIcon />
    </div>
  ),
};

/** Each mark on its sign-in button. The GitHub mark takes the color of the button's label. */
export const OnSsoButtons: Story = {
  name: "On sign-in buttons",
  render: () => (
    <div className="flex w-full max-w-[396px] flex-col gap-[12px]">
      <SsoButton icon={<GoogleIcon size={24} />} label="Sign in with Google" />
      <SsoButton icon={<MicrosoftIcon size={24} />} label="Sign in with Microsoft" />
      <SsoButton icon={<GithubIcon size={24} />} label="Sign in with GitHub" />
    </div>
  ),
};

// The size control, for the Storybook canvas. The docs list `size` in the
// props table instead.
export const Playground: Story = {
  tags: ["!docs"],
  render: (args) => (
    <div className="flex items-center gap-6 text-[var(--text-primary)]">
      <GoogleIcon {...args} />
      <MicrosoftIcon {...args} />
      <GithubIcon {...args} />
    </div>
  ),
};
