import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { Field, PasswordInput } from "./auth-controls";
import {
  PasswordMatchHint,
  PasswordRequirementList,
  PasswordStrengthMeter,
} from "./password-validation";

const meta = {
  title: "Features/Auth/PasswordValidation",
  component: PasswordStrengthMeter,
  args: { password: "" },
} satisfies Meta<typeof PasswordStrengthMeter>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The two password fields of the sign-up page. The meter and the unmet
 * requirements sit under the password, and the match hint under the retyped
 * one. Edit either field to see them update.
 */
export const Live: Story = {
  name: "Sign-up password fields",
  render: function SignUpPasswords() {
    const [password, setPassword] = useState("Northwind2026");
    const [confirm, setConfirm] = useState("Northwind202");
    return (
      <div className="flex w-full max-w-[396px] flex-col gap-[8px]">
        <Field label="Password" htmlFor="pv-password">
          <PasswordInput
            id="pv-password"
            placeholder="At least 10 characters"
            value={password}
            onChange={setPassword}
          />
          <PasswordStrengthMeter password={password} />
          <PasswordRequirementList password={password} />
        </Field>
        <Field label="Retype Password" htmlFor="pv-confirm">
          <PasswordInput
            id="pv-confirm"
            placeholder="At least 10 characters"
            value={confirm}
            onChange={setConfirm}
          />
          <PasswordMatchHint password={password} confirm={confirm} />
        </Field>
      </div>
    );
  },
};

/**
 * The meter at each strength. A password earns one segment for each group of
 * requirements it meets: length, mixed case, a number, and a special
 * character. An empty password shows no meter.
 */
export const StrengthLadder: Story = {
  name: "Strength levels",
  render: () => (
    <div className="flex w-full max-w-[396px] flex-col gap-5">
      {[
        { label: "Long enough", value: "northwindco" },
        { label: "Long enough, mixed case", value: "NorthwindCo" },
        { label: "Long enough, mixed case, a number", value: "Northwind26" },
        { label: "All four", value: "Northwind26!" },
      ].map(({ label, value }) => (
        <div key={label} className="flex flex-col gap-2">
          <span className="font-body text-small text-[var(--text-secondary)]">{label}</span>
          <PasswordStrengthMeter password={value} />
        </div>
      ))}
    </div>
  ),
};

/**
 * The list names only the requirements a password still misses, so it shrinks
 * as the password gets stronger and disappears once all are met.
 */
export const UnmetRequirements: Story = {
  name: "Unmet requirements",
  render: () => (
    <div className="flex w-full max-w-[396px] flex-col gap-5">
      {["north", "northwindco", "Northwind26"].map((value) => (
        <div key={value} className="flex flex-col gap-2">
          <code className="font-mono text-small text-[var(--text-secondary)]">{value}</code>
          <PasswordRequirementList password={value} />
        </div>
      ))}
    </div>
  ),
};

/** The hint under the retyped password, when the two match and when they do not. It stays hidden until you start retyping. */
export const MatchHint: Story = {
  name: "Match hint",
  render: () => (
    <div className="flex w-full max-w-[396px] flex-col gap-4">
      <PasswordMatchHint password="Northwind26!" confirm="Northwind26!" />
      <PasswordMatchHint password="Northwind26!" confirm="Northwind26" />
    </div>
  ),
};
