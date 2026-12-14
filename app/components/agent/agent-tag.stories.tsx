import type { Meta, StoryObj } from "@storybook/react-vite";

import { Tag, TagList } from "./agent-tag";

const meta = {
  title: "Features/Agent/AgentTag",
  component: Tag,
  args: { label: "Marketing" },
  argTypes: {
    size: { control: "inline-radio", options: ["sm", "md"] },
    onRemove: { control: false },
  },
} satisfies Meta<typeof Tag>;
export default meta;

type Story = StoryObj<typeof meta>;

/** One of an agent's tags, as a neutral pill. */
export const Default: Story = {};

/** `size` is `md` by default, or `sm` for a dense row. */
export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Tag label="Marketing" size="md" />
      <Tag label="Marketing" size="sm" />
    </div>
  ),
};

/** With `onRemove`, the tag has a remove button, for a field where the reader edits the tags. */
export const Removable: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Tag label="Marketing" onRemove={() => {}} />
      <Tag label="Marketing" size="sm" onRemove={() => {}} />
    </div>
  ),
};

/** A label longer than the space it has truncates, and the remove button stays in view. */
export const LongLabelTruncates: Story = {
  name: "Long label",
  render: () => (
    <div className="flex w-[180px] items-center">
      <Tag label="Customer success and renewals" onRemove={() => {}} />
    </div>
  ),
};

/**
 * `TagList` is a read-only row of tags: up to `max` of them, two by default,
 * then a count of the rest. With no tags, it shows a dash.
 */
export const List: Story = {
  render: () => (
    <div className="flex w-[260px] flex-col gap-4">
      <TagList tags={[]} />
      <TagList tags={["Marketing"]} />
      <TagList tags={["Marketing", "Legal"]} />
      <TagList tags={["Marketing", "Legal", "Finance", "Support"]} />
      <TagList tags={["Marketing", "Legal", "Finance", "Support"]} max={3} />
    </div>
  ),
};

/** In a column too narrow for its tags, `TagList` clips them and keeps the count in view. */
export const ListInTableCell: Story = {
  name: "List in a narrow column",
  render: () => (
    <div className="w-[140px] overflow-hidden rounded-[8px] border border-solid border-[var(--border-subtle)] p-2">
      <TagList tags={["Customer success", "Legal", "Finance"]} />
    </div>
  ),
};
