import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { AppSidebar } from "./app-sidebar";
import { STORY_USER, stubOrgName } from "./app-sidebar-story-stub";

function Sidebar({ collapsed: initial = false }: { collapsed?: boolean }) {
  stubOrgName();
  const [collapsed, setCollapsed] = useState(initial);
  return (
    <div className="flex h-[720px]">
      <AppSidebar sidebarCollapsed={collapsed} onToggleCollapsed={() => setCollapsed((c) => !c)} user={STORY_USER} />
    </div>
  );
}

const meta = {
  title: "Features/Template/AppSidebar",
  parameters: { router: { initialEntries: ["/home"] } },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** The left sidebar: search, the navigation groups, the Priority bell, and the user menu. */
export const Expanded: Story = { render: () => <Sidebar /> };

/** Collapsed to a rail of icons. */
export const Collapsed: Story = { render: () => <Sidebar collapsed /> };
