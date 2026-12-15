import type { Meta, StoryObj } from "@storybook/react-vite";

import { NewTeamDialog } from "./new-team-dialog";
import { STORY_MEMBERS } from "./user-management-story-fixtures";

const meta = {
  title: "Features/UserManagement/NewTeamDialog",
  component: NewTeamDialog,
  args: { open: true, onClose: () => {}, members: STORY_MEMBERS, onCreate: () => {}, onResult: () => {} },
  parameters: { docs: { story: { height: 560 } } },
} satisfies Meta<typeof NewTeamDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Create a team, optionally with members picked from the list. */
export const Default: Story = {};
