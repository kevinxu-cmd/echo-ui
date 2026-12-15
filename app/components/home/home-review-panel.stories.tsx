import type { Meta, StoryObj } from "@storybook/react-vite";

import { HomeReviewPanel } from "./home-review-panel";
import { NOW, STORY_ATTENTION, STORY_PREVIEWS } from "./home-story-fixtures";

const meta = {
  title: "Features/Home/HomeReviewPanel",
  component: HomeReviewPanel,
  args: {
    row: STORY_ATTENTION[0]!,
    preview: STORY_PREVIEWS["r-41"]!,
    previewUnavailable: false,
    focusActions: false,
    now: NOW,
    viewerId: "me",
    position: { index: 1, total: 2 },
    nextTitle: "Support triage",
    onPrev: () => {},
    onNext: () => {},
    onClose: () => {},
    onResolved: () => {},
  },
  decorators: [
    (Story) => (
      <div className="relative h-[640px] w-[720px] max-w-full overflow-hidden rounded-lg bg-[var(--bg-secondary)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HomeReviewPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** An approval reviewed in place: the run's steps, what is being approved, and the decision. */
export const Approval: Story = {};

/** A failed run, with its error. */
export const Failed: Story = {
  args: { row: STORY_ATTENTION[1]!, preview: STORY_PREVIEWS["r-17"]!, position: { index: 2, total: 2 }, nextTitle: null },
};
