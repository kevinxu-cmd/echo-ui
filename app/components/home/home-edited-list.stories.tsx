import type { Meta, StoryObj } from "@storybook/react-vite";

import { HomeEditedList } from "./home-edited-list";
import { NOW, STORY_AGENT_META, STORY_EDITED } from "./home-story-fixtures";

const meta = {
  title: "Features/Home/HomeEditedList",
  component: HomeEditedList,
  args: { rows: STORY_EDITED, agentMetaById: STORY_AGENT_META, now: NOW, workflowIcons: true },
  decorators: [
    (Story) => (
      <div className="w-[480px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HomeEditedList>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The agents and workflows edited most recently, each with its own icon. */
export const Default: Story = {};

/** With the generic workflow mark instead of each workflow's icon. */
export const GenericGlyphs: Story = { args: { workflowIcons: false } };
