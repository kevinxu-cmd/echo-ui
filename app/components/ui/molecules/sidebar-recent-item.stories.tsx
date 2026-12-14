import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { MoreHorizontal } from "lucide-react";

import { Button } from "../atoms/button";
import { SidebarRecentItem } from "./sidebar-recent-item";

// SidebarRecentItem renders a react-router <Link>; the shared preview router
// supplies it. The 260px secondary-colored box mimics the real sidebar surface.
const withSidebar: Decorator = (Story) => (
  <div className="w-[260px] rounded-lg bg-[var(--bg-secondary)] p-2">
    <Story />
  </div>
);

const meta = {
  title: "Molecules/SidebarRecentItem",
  component: SidebarRecentItem,
  decorators: [withSidebar],
  parameters: { router: { initialEntries: ["/agents/1"] } },
  args: { to: "/agents/1", title: "Customer Support Bot" },
} satisfies Meta<typeof SidebarRecentItem>;
export default meta;

type Story = StoryObj<typeof meta>;

// The docs have no controls panel, and WithMeta already shows a row at rest.
export const Playground: Story = { tags: ["!docs"] };

/** `meta` adds a right-aligned second line, for details such as a type and a size. */
export const WithMeta: Story = {
  args: { title: "Q3 Revenue Dataroom", meta: "Dataroom · 12 KB" },
};

/** `active` highlights the row that is open. */
export const Active: Story = {
  args: { title: "Customer Support Bot", meta: "2h ago", active: true },
};

/** `trailing` holds a row action. Hover the row, or tab to the action, to reveal it. */
export const WithTrailing: Story = {
  args: {
    title: "Customer Support Bot",
    meta: "2h ago",
    trailing: (
      <Button variant="secondary" size="icon" shape="round" aria-label="More" className="size-7">
        <MoreHorizontal aria-hidden className="size-4" />
      </Button>
    ),
  },
};

/** `singleLine` makes a 32px row, and `inlineTrailing` adds a marker after the title, here a status dot. */
export const SingleLine: Story = {
  args: {
    title: "Support Escalation",
    singleLine: true,
    inlineTrailing: <div className="size-2 shrink-0 rounded-full bg-[var(--accent-red)]" />,
  },
};

/**
 * A list with the open row highlighted, a long title that truncates, and an
 * empty placeholder slot at the end that holds the list's height.
 */
export const List: Story = {
  render: () => (
    <div className="flex flex-col gap-1">
      <SidebarRecentItem to="/agents/1" title="Customer Support Bot" meta="2h ago" active />
      <SidebarRecentItem to="/agents/2" title="Sales Assistant" meta="Yesterday" />
      <SidebarRecentItem
        to="/agents/3"
        title="Onboarding Guide with a very long name that truncates"
        meta="3d ago"
      />
    </div>
  ),
};
