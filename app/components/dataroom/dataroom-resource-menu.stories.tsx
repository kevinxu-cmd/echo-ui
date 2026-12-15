import type { Meta, StoryObj } from "@storybook/react-vite";

import { ResourceActionsMenu } from "./dataroom-resource-menu";
import { STORY_FILES, STORY_FOLDERS } from "./dataroom-story-fixtures";

const meta = {
  title: "Features/Dataroom/ResourceActionsMenu",
  component: ResourceActionsMenu,
  args: { resource: STORY_FILES[1]!, folders: STORY_FOLDERS, onResourceAction: () => {} },
  parameters: { docs: { story: { height: 420 } } },
} satisfies Meta<typeof ResourceActionsMenu>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The kebab on a file card; click it for open, rename, move, share, and delete. */
export const OnACard: Story = {
  render: (args) => (
    <div className="flex w-[320px] items-center justify-between rounded-[12px] border border-solid border-[var(--border-subtle)] px-3 py-2">
      <span className="text-body text-[var(--text-primary)]">{args.resource.name}</span>
      <ResourceActionsMenu {...args} />
    </div>
  ),
};
