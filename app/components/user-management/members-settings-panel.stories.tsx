import type { Meta, StoryObj } from "@storybook/react-vite";

import { MembersSettingsPanel } from "./members-settings-panel";
import { useUserManagement } from "./use-user-management";
import { STORY_MEMBERS, STORY_TEAMS } from "./user-management-story-fixtures";

function Panel() {
  const ctrl = useUserManagement({ members: STORY_MEMBERS, teams: STORY_TEAMS });
  return <MembersSettingsPanel ctrl={ctrl} />;
}

const meta = {
  title: "Features/UserManagement/MembersSettingsPanel",
  decorators: [
    (Story) => (
      <div className="max-w-[880px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** The Members tab of Settings: seat use, filters, and the people table. */
export const Default: Story = { render: () => <Panel /> };
