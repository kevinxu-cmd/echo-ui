import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowPaletteSidebar } from "./palette-sidebar";
import { STORY_PALETTE_AGENTS, STORY_TOOL_AGENTS } from "./workflow-story-fixtures";

function Palette({ agentMenu = false }: { agentMenu?: boolean }) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className="relative h-[640px] w-[320px] overflow-hidden rounded-[12px] bg-[var(--bg-tertiary)]">
      <WorkflowPaletteSidebar
        agents={STORY_PALETTE_AGENTS}
        canvasAgentIds={["triage-v3"]}
        agentMenu={agentMenu}
        toolAgents={STORY_TOOL_AGENTS}
        hasTrigger
        onAddAtCenter={() => {}}
        onDropItem={() => false}
        collapsed={collapsed}
        onCollapsedChange={setCollapsed}
      />
    </div>
  );
}

const meta = {
  title: "Features/Workflow/PaletteSidebar",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** The editor's left drawer: nodes, the viewer's agents, and tool agents to drag onto the canvas. */
export const Default: Story = { render: () => <Palette /> };

/** With each agent's versions folded under one row, and a menu per row. */
export const AgentMenu: Story = { render: () => <Palette agentMenu /> };
