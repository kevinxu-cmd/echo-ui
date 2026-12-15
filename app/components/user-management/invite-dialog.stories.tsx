import type { Meta, StoryObj } from "@storybook/react-vite";

import { InviteDialog } from "./invite-dialog";
import { STORY_TEAMS } from "./user-management-story-fixtures";

const meta = {
  title: "Features/UserManagement/InviteDialog",
  component: InviteDialog,
  args: { open: true, onClose: () => {}, teams: STORY_TEAMS, onInvite: async () => ({ added: 0 }), onResult: () => {} },
  parameters: { docs: { story: { height: 560 } } },
} satisfies Meta<typeof InviteDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Invite people: one row per person, with a temporary password, org role and optional team. */
export const Default: Story = {};
