import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { LineChart } from "lucide-react";

import { NavGroup } from "./nav-group";

const ITEMS = [
  { to: "/audit-logs", label: "Overview", end: true },
  { to: "/audit-logs/chats", label: "Chat logs" },
  { to: "/audit-logs/workflows", label: "Run logs" },
];

// The shared preview router supplies the location each story starts at
// (`parameters.router`); this only draws the sidebar surface around the group.
const inSidebar =
  (width = 260): Decorator =>
  (Story) => (
    <div className="max-w-full rounded-lg bg-[var(--bg-secondary)] p-2" style={{ width }}>
      <Story />
    </div>
  );

const startAt = (path: string) => ({ router: { initialEntries: [path] } });

const meta = {
  title: "Molecules/NavGroup",
  component: NavGroup,
  args: { to: "/audit-logs", label: "Audit logs", icon: <LineChart aria-hidden className="size-4" />, items: ITEMS },
} satisfies Meta<typeof NavGroup>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Away from its pages, the group shows only its row, closed. Clicking the row opens it. */
export const Closed: Story = { decorators: [inSidebar()], parameters: startAt("/dataroom") };

/** On one of its pages, the group starts open and marks that page. */
export const OpenOnChats: Story = {
  name: "Open on one of its pages",
  decorators: [inSidebar()],
  parameters: startAt("/audit-logs/chats"),
};

/** Deeper under one of its pages, such as a single run under Run logs, the group still opens and marks that page. */
export const OpenOnDetail: Story = {
  name: "Open below one of its pages",
  decorators: [inSidebar()],
  parameters: startAt("/audit-logs/workflows/run/run-1"),
};

/** In the collapsed sidebar, the group is an icon button. Hovering or focusing it opens a flyout with its pages. */
export const Collapsed: Story = {
  args: { collapsed: true },
  decorators: [inSidebar(56)],
  parameters: startAt("/audit-logs/chats"),
};
