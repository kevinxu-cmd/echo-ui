import type { Meta, StoryObj } from "@storybook/react-vite";

import { RoleBadge } from "./role-badge";

const meta = {
  title: "Features/UserManagement/RoleBadge",
  component: RoleBadge,
  args: { role: "admin", withChevron: false },
  argTypes: { role: { control: "inline-radio", options: ["owner", "admin", "member"] } },
} satisfies Meta<typeof RoleBadge>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Owner is purple, Admin is orange, and Member is blue. */
export const Roles: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <RoleBadge role="owner" />
      <RoleBadge role="admin" />
      <RoleBadge role="member" />
    </div>
  ),
};

/**
 * With a chevron, the badge is the trigger of a menu that changes the role, as
 * in the members table.
 */
export const WithChevron: Story = {
  name: "With a chevron",
  args: { role: "admin", withChevron: true },
};
