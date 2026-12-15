import type { Meta, StoryObj } from "@storybook/react-vite";
import { Gauge } from "lucide-react";

import { STORY_USER, stubOrgName } from "./app-sidebar-story-stub";
import { NavMockPage } from "./nav-mock-page";

const meta = {
  title: "Features/Template/NavMockPage",
  component: NavMockPage,
  args: {
    user: STORY_USER,
    icon: Gauge,
    title: "Usage",
    summary: "How much each team spends on models and tools, and where it goes.",
    sections: [
      { name: "Spend by team", detail: "This month's model and tool cost, per team." },
      { name: "Top agents", detail: "The agents with the most chats and tokens." },
      { name: "Budgets", detail: "Monthly limits, and who is told when a team nears one." },
    ],
  },
  decorators: [
    (Story) => {
      stubOrgName();
      return (
        <div className="flex h-[640px] w-full">
          <Story />
        </div>
      );
    },
  ],
  parameters: { router: { initialEntries: ["/usage"] } },
} satisfies Meta<typeof NavMockPage>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A page that is not built yet: the sidebar and header, what the page is for, and its sections. */
export const Default: Story = {};
