import type { Meta, StoryObj } from "@storybook/react-vite";

import { CrawlLimitDialog } from "./dataroom-crawl-limit-dialog";

const meta = {
  title: "Features/Dataroom/CrawlLimitDialog",
  component: CrawlLimitDialog,
  args: { onClose: () => {} },
} satisfies Meta<typeof CrawlLimitDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const LimitReached: Story = {};

/** The crawl stopped part-way, so some discovered links are still queued. */
export const LinksLeftUncrawled: Story = {
  args: { remaining: 14 },
};
