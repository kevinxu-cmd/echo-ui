import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowPaletteSidebar } from "./palette-sidebar";
import { STORY_PALETTE_AGENTS, STORY_TOOL_AGENTS } from "./workflow-story-fixtures";

function InPalette() {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className="relative h-[640px] w-[320px] overflow-hidden rounded-[12px] bg-[var(--bg-tertiary)]">
      <WorkflowPaletteSidebar
        agents={STORY_PALETTE_AGENTS}
        canvasAgentIds={["triage-v3"]}
        agentMenu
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
  title: "Features/Workflow/MyAgentsList",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** My Agents in the palette: one row per agent, its versions folded underneath, the one on the canvas marked. */
export const InThePalette: Story = { render: () => <InPalette /> };
