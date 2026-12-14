import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Folder, MessageSquare, Settings } from "lucide-react";

import { NavItem } from "./nav-item";

// NavItem renders a react-router <NavLink>; the shared preview router starts
// at "/agents" so the Agents item renders as the active (aria-current=page)
// row. The 260px secondary-colored box mimics the real sidebar surface so
// hover/active tokens read correctly.
const withSidebar: Decorator = (Story) => (
  <div className="w-[260px] rounded-lg bg-[var(--bg-secondary)] p-2">
    <Story />
  </div>
);

const meta = {
  title: "Molecules/NavItem",
  component: NavItem,
  decorators: [withSidebar],
  parameters: { router: { initialEntries: ["/agents"] } },
  args: {
    to: "/agents",
    label: "Agents",
    icon: <MessageSquare aria-hidden className="size-4" />,
  },
} satisfies Meta<typeof NavItem>;
export default meta;

type Story = StoryObj<typeof meta>;

// Active by default because the router starts at "/agents". The docs have no
// controls panel, and List already shows the default.
export const Playground: Story = { tags: ["!docs"] };

/** A list of destinations. The item for the open page, here Agents, is highlighted. */
export const List: Story = {
  render: () => (
    <nav className="flex flex-col gap-1">
      <NavItem to="/agents" icon={<MessageSquare aria-hidden className="size-4" />} label="Agents" />
      <NavItem to="/datarooms" icon={<Folder aria-hidden className="size-4" />} label="Datarooms" />
      <NavItem to="/logs" icon={<FileText aria-hidden className="size-4" />} label="Logs" />
      <NavItem to="/settings" icon={<Settings aria-hidden className="size-4" />} label="Settings" />
    </nav>
  ),
};

/** `trailing` holds a count after the label. */
export const WithTrailing: Story = {
  render: () => (
    <nav className="flex flex-col gap-1">
      <NavItem
        to="/agents"
        icon={<MessageSquare aria-hidden className="size-4" />}
        label="Agents"
        trailing={
          <span className="rounded-full bg-[var(--bg-elevated)] px-1.5 text-caption text-[var(--text-secondary)]">
            4
          </span>
        }
      />
    </nav>
  ),
};

/** `collapsed` shows the icons alone. Hover one to see its label. */
export const Collapsed: Story = {
  render: () => (
    <nav className="flex w-[52px] flex-col items-center gap-1">
      <NavItem to="/agents" collapsed icon={<MessageSquare aria-hidden className="size-4" />} label="Agents" />
      <NavItem to="/datarooms" collapsed icon={<Folder aria-hidden className="size-4" />} label="Datarooms" />
      <NavItem to="/settings" collapsed icon={<Settings aria-hidden className="size-4" />} label="Settings" />
    </nav>
  ),
};
