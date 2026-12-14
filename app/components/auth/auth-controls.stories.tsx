import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { CheckboxField, Field, PasswordInput, TextInput } from "./auth-controls";

const meta = {
  title: "Features/Auth/AuthControls",
  component: TextInput,
  argTypes: { children: { control: false } },
} satisfies Meta<typeof TextInput>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The controls stacked the way the sign-up page lays them out: a text field for
 * the work email, two password fields, and the consent checkboxes.
 */
export const SignUpForm: Story = {
  name: "Sign-up form",
  render: function SignUpFormStory() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [agreed, setAgreed] = useState(false);
    const [updates, setUpdates] = useState(true);
    return (
      <form className="flex w-full max-w-[396px] flex-col gap-[8px]">
        <Field htmlFor="signup-email" label="Work Email">
          <TextInput
            id="signup-email"
            type="email"
            placeholder="you@company.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field htmlFor="signup-password" label="Password">
          <PasswordInput
            id="signup-password"
            placeholder="At least 10 characters"
            value={password}
            onChange={setPassword}
          />
        </Field>
        <Field htmlFor="signup-confirm" label="Retype Password">
          <PasswordInput
            id="signup-confirm"
            placeholder="At least 10 characters"
            value={confirm}
            onChange={setConfirm}
          />
        </Field>
        <div className="flex w-full flex-col gap-[12px] pt-[4px] font-body text-small font-medium leading-[18px] tracking-body">
          <CheckboxField
            id="signup-terms"
            checked={agreed}
            onChange={setAgreed}
            labelClassName="text-[var(--text-primary)]"
          >
            I agree to Echo's Terms of Service and Privacy Policy.
          </CheckboxField>
          <CheckboxField
            id="signup-updates"
            checked={updates}
            onChange={setUpdates}
            labelClassName="text-[var(--text-secondary)]"
          >
            Send me product updates and research from the Echo team.
          </CheckboxField>
        </div>
      </form>
    );
  },
};

/**
 * A `TextInput` in a `Field`. The input takes the attributes of a native text
 * input, such as `type`, `placeholder`, and `autoComplete`.
 */
export const TextField: Story = {
  name: "Text field",
  render: () => (
    <div className="w-full max-w-[396px]">
      <Field label="Work Email" htmlFor="controls-email">
        <TextInput id="controls-email" type="email" placeholder="you@company.com" />
      </Field>
    </div>
  ),
};

/** Click the eye icon to show the password as plain text, and click it again to hide it. */
export const Password: Story = {
  name: "Password field",
  render: function PasswordStory() {
    const [value, setValue] = useState("Northwind-2026");
    return (
      <div className="w-full max-w-[396px]">
        <Field label="Password" htmlFor="controls-password">
          <PasswordInput
            id="controls-password"
            placeholder="At least 10 characters"
            value={value}
            onChange={setValue}
          />
        </Field>
      </div>
    );
  },
};

/**
 * Checkbox rows, checked and unchecked. Click the box or its label to toggle
 * it.
 */
export const Checkboxes: Story = {
  render: function CheckboxStory() {
    const [agreed, setAgreed] = useState(true);
    const [updates, setUpdates] = useState(false);
    return (
      <div className="flex w-full max-w-[396px] flex-col gap-[12px] font-body text-small font-medium leading-[18px] tracking-body">
        <CheckboxField
          id="controls-terms"
          checked={agreed}
          onChange={setAgreed}
          labelClassName="text-[var(--text-primary)]"
        >
          I agree to Echo's Terms of Service and Privacy Policy.
        </CheckboxField>
        <CheckboxField
          id="controls-updates"
          checked={updates}
          onChange={setUpdates}
          labelClassName="text-[var(--text-secondary)]"
        >
          Send me product updates and research from the Echo team.
        </CheckboxField>
      </div>
    );
  },
};
