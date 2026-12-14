import type { Meta, StoryObj } from "@storybook/react-vite";

import { DataroomDeleteConfirm } from "./dataroom-delete-confirm";
import { STORY_FILES, STORY_FOLDERS } from "./dataroom-story-fixtures";

const meta = {
  title: "Features/Dataroom/DeleteConfirm",
  component: DataroomDeleteConfirm,
  args: {
    resources: [STORY_FILES[1]],
    onClose: () => {},
    // Never settles, so pressing Delete holds the busy state for review.
    onConfirm: () => new Promise(() => {}),
  },
} satisfies Meta<typeof DataroomDeleteConfirm>;
export default meta;

type Story = StoryObj<typeof meta>;

export const OneFile: Story = {};

export const OneFolder: Story = { args: { resources: [STORY_FOLDERS[0]] } };

/** A mixed selection: the title and the button name what goes. */
export const Selection: Story = {
  args: { resources: [STORY_FOLDERS[1], STORY_FILES[0], STORY_FILES[3]] },
};
