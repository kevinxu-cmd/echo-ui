import type { Meta, StoryObj } from "@storybook/react-vite";

import { TeamsSettingsPanel } from "./teams-settings-panel";
import { useUserManagement } from "./use-user-management";
import { STORY_MEMBERS, STORY_TEAMS } from "./user-management-story-fixtures";

function Panel() {
  const ctrl = useUserManagement({ members: STORY_MEMBERS, teams: STORY_TEAMS });
  return <TeamsSettingsPanel ctrl={ctrl} />;
}

const meta = {
  title: "Features/UserManagement/TeamsSettingsPanel",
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

/** The Teams tab of Settings: its description, New team, and the teams. */
export const Default: Story = { render: () => <Panel /> };
