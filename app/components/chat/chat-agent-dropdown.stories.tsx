import type { Meta, StoryObj } from "@storybook/react-vite";

import { ChatAgentDropdown } from "./chat-agent-dropdown";
import type { AgentTriggerOption } from "./chat-agent-dropdown-core";

const OPTIONS: AgentTriggerOption[] = [
  { id: "legal", name: "Legal", iconName: "Scale", color: "#0d9488", blurb: "Contract review" },
  { id: "sales", name: "Sales", iconName: "TrendingUp", color: "#2563eb", blurb: "Pipeline help" },
  { id: "support", name: "Support", iconName: "LifeBuoy", color: "#db2777", blurb: "Tickets" },
  { id: "finance", name: "Finance", iconName: "Landmark", color: "#ca8a04", blurb: "Close and reconciliation" },
];

const meta = {
  title: "Features/Chat/ChatAgentDropdown",
  component: ChatAgentDropdown,
  // The panel opens upward over the composer, so the trigger sits low in the frame.
  decorators: [(Story) => <div className="pt-[420px]"><Story /></div>],
  args: {
    state: { state: "selected", agent: OPTIONS[0] },
    options: OPTIONS,
    selectedAgentId: "legal",
    onSelect: () => {},
    onBrowseAll: () => {},
    onOpenSettings: () => {},
  },
} satisfies Meta<typeof ChatAgentDropdown>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Click the trigger to open the panel with its search field. */
export const Selected: Story = {};
