import type { Meta, StoryObj } from "@storybook/react-vite";

import { DataroomCrawlPanel } from "./dataroom-crawl-panel";
import { STORY_FOLDERS } from "./dataroom-story-fixtures";

const meta = {
  title: "Features/Dataroom/CrawlPanel",
  component: DataroomCrawlPanel,
  args: { open: true, onClose: () => {}, folders: STORY_FOLDERS, onCrawl: () => {} },
  decorators: [
    (Story) => (
      <div className="flex h-[640px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DataroomCrawlPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The panel that crawls a website into a folder. */
export const Default: Story = {};
