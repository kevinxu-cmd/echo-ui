import type { Meta, StoryObj } from "@storybook/react-vite";

import { VersionTag } from "./version-tag";

const meta = {
  title: "Features/Workflow/VersionTag",
  component: VersionTag,
  args: { label: "v3" },
} satisfies Meta<typeof VersionTag>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Beside a run's name and start time, at the size it appears in the product. */
export const InRunChrome: Story = {
  name: "Beside a run's name",
  render: () => (
    <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
      <span className="font-semibold text-[var(--text-secondary)]">Run 12</span>
      <VersionTag label="v3" />
      <span>5m ago</span>
    </span>
  ),
};

/** The tag fits its label, from a single-digit version to a draft. */
export const Labels: Story = {
  name: "Label lengths",
  render: () => (
    <div className="flex items-center gap-2">
      <VersionTag label="v1" />
      <VersionTag label="v12" />
      <VersionTag label="v128" />
      <VersionTag label="draft" />
    </div>
  ),
};

// The tag on its own, for the Storybook controls. The docs leave it out: the
// stories above show the same tag.
export const Default: Story = {
  tags: ["!docs"],
};
