import type { Meta, StoryObj } from "@storybook/react-vite";

import { StatusBadge } from "./status-badge";

const meta = {
  title: "Features/UserManagement/StatusBadge",
  component: StatusBadge,
  args: { status: "active" },
  argTypes: { status: { control: "inline-radio", options: ["active", "invited", "deactivated"] } },
} satisfies Meta<typeof StatusBadge>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * Active is green, Invited is yellow, and Deactivated is gray. The members
 * table shows the badge next to the name of anyone who is not active.
 */
export const Statuses: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <StatusBadge status="active" />
      <StatusBadge status="invited" />
      <StatusBadge status="deactivated" />
    </div>
  ),
};
