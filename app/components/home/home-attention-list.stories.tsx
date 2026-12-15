import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { HomeAttentionList } from "./home-attention-list";
import { NOW, STORY_ATTENTION, STORY_PREVIEWS } from "./home-story-fixtures";

function List() {
  const [selected, setSelected] = useState<string | null>(STORY_ATTENTION[0]!.id);
  return (
    <HomeAttentionList
      rows={STORY_ATTENTION}
      now={NOW}
      previews={STORY_PREVIEWS}
      selectedRowId={selected}
      onOpen={(row) => setSelected(row.id)}
    />
  );
}

const meta = {
  title: "Features/Home/HomeAttentionList",
  component: HomeAttentionList,
  args: { rows: STORY_ATTENTION, now: NOW, previews: STORY_PREVIEWS, selectedRowId: null, onOpen: () => {} },
  decorators: [
    (Story) => (
      <div className="w-[560px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HomeAttentionList>;
export default meta;

type Story = StoryObj<typeof meta>;

/** What needs a person: an approval, a failed run, and an agent still being prepared. */
export const Default: Story = { render: () => <List /> };
