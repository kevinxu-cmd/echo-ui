import type { Meta, StoryObj } from "@storybook/react-vite";

import { CrawlFailuresDialog } from "./dataroom-crawl-failures";

const meta = {
  title: "Features/Dataroom/CrawlFailuresDialog",
  component: CrawlFailuresDialog,
  args: {
    failedUrls: [
      { url: "https://docs.example.com/pricing", error: "403 Forbidden" },
      { url: "https://docs.example.com/changelog/2026/a-very-long-path-that-truncates", error: "Timed out after 30s" },
      { url: "https://docs.example.com/legacy", error: "404 Not Found" },
    ],
    onClose: () => {},
    onRetry: () => {},
  },
} satisfies Meta<typeof CrawlFailuresDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Opens with every failed page selected, so Retry is live. */
export const AllSelected: Story = {};

export const SingleFailure: Story = {
  args: { failedUrls: [{ url: "https://docs.example.com/pricing", error: "403 Forbidden" }] },
};
