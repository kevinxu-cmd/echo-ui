import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { HomeNeedsYou } from "./home-needs-you";
import { NOW, STORY_ATTENTION, STORY_PREVIEWS } from "./home-story-fixtures";

function NeedsYou() {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <HomeNeedsYou
      rows={STORY_ATTENTION}
      now={NOW}
      selectedRowId={selected}
      onReview={setSelected}
      onApprove={() => undefined}
      viewerId="me"
      previews={STORY_PREVIEWS}
    />
  );
}

const meta = {
  title: "Features/Home/HomeNeedsYou",
  component: HomeNeedsYou,
  args: { rows: STORY_ATTENTION, now: NOW, selectedRowId: null, onReview: () => {} },
  decorators: [
    (Story) => (
      <div className="w-[560px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HomeNeedsYou>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Runs that wait on the viewer, with a quick Approve for the ones they started. */
export const Default: Story = { render: () => <NeedsYou /> };

/** Nothing needs the viewer. */
export const Empty: Story = { args: { rows: [] } };

/** The queue failed to load: unknown, never empty. */
export const Unavailable: Story = { args: { rows: [], unavailable: true } };
