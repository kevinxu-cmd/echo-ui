import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { AgentSidebar, type AgentSidebarVersion } from "./agent-sidebar";

const VERSIONS: AgentSidebarVersion[] = [
  { id: "v4", n: 4, title: "Tighter indemnity prompt", date: "Sep 24", author: "Jordan Reyes", current: true },
  { id: "v3", n: 3, title: "Add EU clause library", date: "Sep 21", author: "Jordan Reyes" },
  { id: "v2", n: 2, title: "v2", date: "Aug 30", author: "Priya Shah" },
  { id: "v1", n: 1, title: "First draft", date: "Aug 12", author: "Priya Shah" },
];

function Sidebar() {
  const [selected, setSelected] = useState<string | null>("v4");
  return (
    <AgentSidebar
      versions={VERSIONS}
      headVersionId="v4"
      selectedVersionId={selected}
      onSelectVersion={setSelected}
      onDeleteVersion={() => {}}
      onRenameVersion={() => {}}
    />
  );
}

const meta = {
  title: "Features/Agent/AgentSidebar",
  component: AgentSidebar,
  decorators: [
    (Story) => (
      <div className="w-[260px] rounded-[12px] bg-[var(--bg-secondary)] p-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AgentSidebar>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A draft's versions in the app sidebar on the agent editor; hover one to rename or delete it. */
export const Default: Story = { render: () => <Sidebar /> };
