import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { AuthCard } from "./auth-card";
import { Field, PasswordInput, TextInput } from "./auth-controls";
import { AuthSwitchPrompt, Divider, PrimaryButton, SsoButton } from "./auth-primitives";
import { GoogleIcon } from "./brand-icons";

const LOGIN_LABEL_CLASS =
  "font-body text-paragraph font-bold leading-[1.5] tracking-body text-[var(--text-primary)]";

const meta = {
  title: "Features/Auth/AuthCard",
  component: AuthCard,
  parameters: { layout: "fullscreen" },
  args: {
    children: (
      <p className="font-body text-body text-[var(--text-secondary)]">
        The page's form goes here.
      </p>
    ),
  },
  argTypes: { children: { control: false } },
  decorators: [
    // AuthCard is at least as tall as the viewport. A docs preview frame is
    // sized to its story, so a viewport-tall story would grow the frame
    // without end; lifting the minimum keeps the frame at the card's height.
    (Story) => (
      <div className="[&>main]:min-h-0">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AuthCard>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The Log in page: the brand header, then Sign in with Google, the email and
 * password form, and a link to create an account. Log in turns on once both
 * fields are filled in.
 */
export const LogIn: Story = {
  name: "Log in page",
  render: function LogInPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    return (
      <AuthCard>
        <div className="flex w-full flex-col items-start gap-[20px]">
          <h1 className="font-heading text-h6 text-[var(--text-primary)]">Log in</h1>
          <div className="flex w-full flex-col gap-[12px]">
            <SsoButton icon={<GoogleIcon size={24} />} label="Sign in with Google" />
            <Divider label="or sign in with email" />
            <form
              className="flex w-full flex-col items-start gap-[20px]"
              onSubmit={(event) => event.preventDefault()}
            >
              <Field htmlFor="login-email" label="Email" labelClassName={LOGIN_LABEL_CLASS}>
                <TextInput
                  id="login-email"
                  type="email"
                  placeholder="Email Address"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </Field>
              <Field htmlFor="login-password" label="Password" labelClassName={LOGIN_LABEL_CLASS}>
                <PasswordInput
                  id="login-password"
                  placeholder="Password"
                  value={password}
                  onChange={setPassword}
                />
              </Field>
              <PrimaryButton type="submit" weightClass="font-normal" disabled={!email || !password}>
                Log in
              </PrimaryButton>
            </form>
          </div>
          <div className="font-body text-body font-medium leading-[21px] tracking-body">
            <AuthSwitchPrompt
              text="New to Echo?"
              linkText="Create new account →"
              to="/signup"
            />
          </div>
        </div>
      </AuthCard>
    );
  },
};

/** The card on its own: the brand header, then whatever you pass as children. */
export const Empty: Story = {
  name: "Card with placeholder content",
};
