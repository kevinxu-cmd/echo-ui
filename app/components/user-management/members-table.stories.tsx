import type { Meta, StoryObj } from "@storybook/react-vite";

import { MembersTable } from "./members-table";
import { useUserManagement } from "./use-user-management";
import { STORY_MEMBERS, STORY_TEAMS } from "./user-management-story-fixtures";

function Table({ empty = false }: { empty?: boolean }) {
  const ctrl = useUserManagement({ members: empty ? [] : STORY_MEMBERS, teams: STORY_TEAMS });
  return <MembersTable ctrl={ctrl} currentUserId="u1" onInviteClick={() => {}} onMemberSettings={() => {}} />;
}

const meta = {
  title: "Features/UserManagement/MembersTable",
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

/** The organization's people, sortable, with a checkbox and a menu on each row. */
export const Default: Story = { render: () => <Table /> };

/** No people yet: it says so and offers Invite people. */
export const Empty: Story = { render: () => <Table empty /> };
