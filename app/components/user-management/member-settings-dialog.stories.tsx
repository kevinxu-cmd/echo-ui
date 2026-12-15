import type { Meta, StoryObj } from "@storybook/react-vite";

import { MemberSettingsDialog } from "./member-settings-dialog";
import { useUserManagement } from "./use-user-management";
import { STORY_MEMBERS, STORY_TEAMS, stubApiKeys } from "./user-management-story-fixtures";

function MemberSettings() {
  stubApiKeys();
  const ctrl = useUserManagement({ members: STORY_MEMBERS, teams: STORY_TEAMS });
  return <MemberSettingsDialog member={ctrl.members[1] ?? null} ctrl={ctrl} onClose={() => {}} />;
}

const meta = {
  title: "Features/UserManagement/MemberSettingsDialog",
  parameters: { docs: { story: { height: 720 } } },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** Role, teams, password reset, API keys, and access for one person. */
export const Default: Story = { render: () => <MemberSettings /> };
