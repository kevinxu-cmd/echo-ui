import type { Meta, StoryObj } from "@storybook/react-vite";

import { GithubIcon, GoogleIcon, MicrosoftIcon } from "./brand-icons";
import { AuthSwitchPrompt, Divider, PrimaryButton, SsoButton } from "./auth-primitives";

const meta = {
  title: "Features/Auth/AuthPrimitives",
  component: SsoButton,
  args: { icon: <GoogleIcon />, label: "Sign in with Google" },
  decorators: [
    (Story) => (
      <div className="flex w-[400px] flex-col gap-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SsoButton>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The pieces the sign-in and sign-up pages are built from, in page order. */
export const Together: Story = {
  render: () => (
    <>
      <SsoButton icon={<GoogleIcon />} label="Sign in with Google" />
      <Divider label="or sign in with email" />
      <PrimaryButton>Continue</PrimaryButton>
      <PrimaryButton disabled>Continue</PrimaryButton>
      <AuthSwitchPrompt text="New to Echo?" linkText="Create new account" to="/signup" />
    </>
  ),
};

/** Icon-only SSO buttons, as the sign-up row lays them out. */
export const IconOnly: Story = {
  render: () => (
    <div className="flex gap-3">
      <SsoButton icon={<GoogleIcon />} ariaLabel="Sign up with Google" />
      <SsoButton icon={<GithubIcon />} ariaLabel="Sign up with GitHub" />
      <SsoButton icon={<MicrosoftIcon />} ariaLabel="Sign up with Microsoft" />
    </div>
  ),
};
