import type { Meta, StoryObj } from "@storybook/react-vite";

import { DraftFilterChip } from "./draft-filter";

const meta = {
  title: "Features/Library/DraftFilterChip",
  component: DraftFilterChip,
  args: { draftName: "Contract Analyst", onClear: () => {} },
} satisfies Meta<typeof DraftFilterChip>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The shelf header's chip when the shelf shows one draft's versions; the x clears it. */
export const Default: Story = {};
