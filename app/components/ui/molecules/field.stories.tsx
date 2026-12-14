import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Checkbox } from "../atoms/checkbox";
import { Input } from "../atoms/input";
import { Switch } from "../atoms/switch";
import { Textarea } from "../atoms/textarea";
import { Field } from "./field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

const meta = {
  title: "Molecules/Field",
  component: Field,
  args: {
    label: "Workspace name",
    description: "Shown to everyone you invite.",
    children: <Input placeholder="Acme Inc." />,
  },
  argTypes: {
    layout: { control: "inline-radio", options: ["stacked", "inline"] },
    required: { control: "boolean" },
    optional: { control: "boolean" },
  },
  decorators: [
    (Story) => (
      <div className="w-[420px] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Field>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

// Checkbox and Switch take their name from the label, so they get no ariaLabel here.
function SwitchRow() {
  const [on, setOn] = useState(true);
  return (
    <Field layout="inline" label="Email alerts" description="A digest when a run fails.">
      <Switch on={on} onChange={setOn} />
    </Field>
  );
}

function CheckboxRow() {
  const [checked, setChecked] = useState(false);
  return (
    <Field
      layout="inline"
      label="Accept the data terms"
      description="Required before the first import."
      error={checked ? undefined : "Accept the terms to continue."}
      required
    >
      <Checkbox checked={checked} onChange={() => setChecked((value) => !value)} />
    </Field>
  );
}

function Gallery() {
  return (
    <div className="flex flex-col gap-5">
      <Field label="Workspace name" description="Shown to everyone you invite." required>
        <Input placeholder="Acme Inc." />
      </Field>
      <Field label="Prefix" optional>
        <Input placeholder="reports/2026/" />
      </Field>
      <Field label="Endpoint URL" error="Use an https:// address.">
        <Input defaultValue="ftp://files.acme.test" />
      </Field>
      <Field label="Instructions" description="The agent reads these before every run.">
        <Textarea placeholder="Summarise the thread, then draft a reply." />
      </Field>
      <Field label="Role">
        {(control) => (
          <Select defaultValue="member">
            <SelectTrigger {...control}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="member">Member</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>
      <Field layout="inline" label="Display name" description="How teammates see you.">
        <Input size="sm" className="w-[180px]" defaultValue="Jordan" />
      </Field>
      <Field layout="inline" label="Confirm password" error="Passwords do not match.">
        <Input size="sm" type="password" className="w-[180px]" defaultValue="hunter2" />
      </Field>
      <SwitchRow />
      <CheckboxRow />
      <Field labelTone="muted" label="Output format" description="How this step hands its result on.">
        <Input size="sm" defaultValue="Markdown summary" />
      </Field>
    </div>
  );
}

/** Stacked and inline, with help, required and optional markers, an error, each house control, and the muted inspector label. */
export const AllStates: Story = { render: () => <Gallery /> };

export const AllStatesDark: Story = { render: () => <Gallery />, globals: { theme: "dark" } };
