import type { Meta, StoryObj } from "@storybook/react-vite";

import { TeamsPanel } from "./teams-panel";
import { useUserManagement } from "./use-user-management";
import { STORY_MEMBERS, STORY_TEAMS } from "./user-management-story-fixtures";

function Panel() {
  const ctrl = useUserManagement({ members: STORY_MEMBERS, teams: STORY_TEAMS });
  return <TeamsPanel ctrl={ctrl} onNewTeam={() => {}} />;
}

const meta = {
  title: "Features/UserManagement/TeamsPanel",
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

/** The teams, each expandable to its members. */
export const Default: Story = { render: () => <Panel /> };
