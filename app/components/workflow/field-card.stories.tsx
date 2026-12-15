import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowFieldCard } from "./field-card";

const PROMPT =
  "Read the customer's email and decide whether the refund fits the policy.\n\nApprove refunds under $200 for orders placed in the last 30 days. Send anything else to a person.";

function EditableCard() {
  const [value, setValue] = useState(PROMPT);
  return <WorkflowFieldCard label="Instructions" value={value} onChange={setValue} maxRows={8} context="Support Triage" />;
}

const meta = {
  title: "Features/Workflow/WorkflowFieldCard",
  component: WorkflowFieldCard,
  args: { label: "Instructions", value: PROMPT, maxRows: 8 },
  decorators: [
    (Story) => (
      <div className="w-[380px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkflowFieldCard>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A long text field in the inspector: a card that grows to a limit, with a button to open a larger editor. */
export const Editable: Story = { render: () => <EditableCard /> };

/** Read-only, on a published version. */
export const ReadOnly: Story = {};

/** Empty and required. */
export const Required: Story = {
  args: { value: "", onChange: () => {}, placeholder: "Tell the agent what to do", required: true, invalid: true, minRows: 3 },
};
