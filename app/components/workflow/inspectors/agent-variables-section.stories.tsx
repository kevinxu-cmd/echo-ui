import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { AgentVariablesSection, RequiredInfoSection } from "./agent-variables-section";

function Drawer({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-[380px] flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      {children}
    </div>
  );
}

function Sections() {
  const [variables, setVariables] = useState(["Order number", "Customer email"]);
  const [required, setRequired] = useState(["Refund amount", "Tax ID"]);
  return (
    <>
      <AgentVariablesSection variables={variables} onChange={setVariables} />
      <RequiredInfoSection items={required} onChange={setRequired} />
    </>
  );
}

const meta = {
  title: "Features/Workflow/Inspectors/AgentVariablesSection",
  component: AgentVariablesSection,
  args: { variables: [], onChange: () => {} },
  decorators: [
    (Story) => (
      <Drawer>
        <Story />
      </Drawer>
    ),
  ],
} satisfies Meta<typeof AgentVariablesSection>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Run inputs the runner fills in, and the items the agent must find. Type a name and press Enter to add one. */
export const Default: Story = { render: () => <Sections /> };

/** Nothing added yet: only the add field. */
export const Empty: Story = {};
