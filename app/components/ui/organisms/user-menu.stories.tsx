import type { Meta, StoryObj } from "@storybook/react-vite";
import { CreditCard, LogOut, Settings, User } from "lucide-react";
import { expect, userEvent, within } from "storybook/test";

import { UserMenu, type UserMenuItemData } from "./user-menu";

const AVATAR =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI5NiIgaGVpZ2h0PSI5NiI+PHJlY3Qgd2lkdGg9Ijk2IiBoZWlnaHQ9Ijk2IiBmaWxsPSIjM2I3NmY2Ii8+PGNpcmNsZSBjeD0iNDgiIGN5PSIzOCIgcj0iMTciIGZpbGw9IiNmZmZmZmYiLz48cmVjdCB4PSIyMCIgeT0iNjAiIHdpZHRoPSI1NiIgaGVpZ2h0PSIzNCIgcng9IjE3IiBmaWxsPSIjZmZmZmZmIi8+PC9zdmc+";

const items: UserMenuItemData[] = [
  { icon: <User aria-hidden />, label: "Profile", onSelect: () => {} },
  { icon: <Settings aria-hidden />, label: "Settings", shortcut: "⌘,", onSelect: () => {} },
  { icon: <CreditCard aria-hidden />, label: "Billing", onSelect: () => {} },
  { icon: <LogOut aria-hidden />, label: "Log out", destructive: true, separatorBefore: true, onSelect: () => {} },
];

const meta = {
  title: "Organisms/UserMenu",
  component: UserMenu,
  decorators: [
    (Story) => (
      <div className="w-[260px] rounded-lg bg-[var(--bg-secondary)] p-2">
        <Story />
      </div>
    ),
  ],
  args: { name: "Maya Lindqvist", plan: "Pro plan", email: "maya@example.com", items },
} satisfies Meta<typeof UserMenu>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The trigger at rest, with no avatar image. Click it to open the menu. */
export const Closed: Story = { parameters: { docs: { story: { height: 280 } } } };

/** With `avatarUrl`, the image replaces the plain circle. */
export const WithAvatar: Story = {
  parameters: { docs: { story: { height: 280 } } },
  args: { avatarUrl: AVATAR },
};

// UserMenu owns its Radix trigger and exposes no `defaultOpen`, so the menu is
// opened via a play interaction (Storybook runs it automatically on load). The
// docs do not run play functions, so there it would only repeat Closed.
export const Open: Story = {
  tags: ["!docs"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Maya Lindqvist/i }));
    await expect(await within(document.body).findByRole("menu")).toBeInTheDocument();
  },
};

// Collapsed renders nothing, so the docs leave it out; the guidance says so.
export const Collapsed: Story = {
  tags: ["!docs"],
  render: (args) => (
    <div>
      <p className="mb-2 text-small text-[var(--text-muted)]">
        UserMenu renders nothing when collapsed.
      </p>
      <UserMenu {...args} collapsed />
    </div>
  ),
};
