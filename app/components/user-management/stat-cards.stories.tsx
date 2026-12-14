import type { Meta, StoryObj } from "@storybook/react-vite";

import { StatCards } from "./stat-cards";

const meta = {
  title: "Features/UserManagement/StatCards",
  component: StatCards,
  decorators: [
    (Story) => (
      <div className="max-w-[560px]">
        <Story />
      </div>
    ),
  ],
  args: {
    stats: { seatsUsed: 15, seatLimit: 25, admins: 3, members: 12, teams: 4, total: 15, invited: 3, deactivated: 0 },
  },
} satisfies Meta<typeof StatCards>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The member count, with the number of invites still pending beside it, and the team count. */
export const Default: Story = {};

/** With no pending invites, the member count reads all active. */
export const AllActive: Story = {
  name: "No pending invites",
  args: {
    stats: { seatsUsed: 6, seatLimit: 25, admins: 1, members: 5, teams: 1, total: 6, invited: 0, deactivated: 0 },
  },
};
