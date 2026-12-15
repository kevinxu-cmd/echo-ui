import type { Meta, StoryObj } from "@storybook/react-vite";

import { DataroomPickerBreadcrumb, DataroomPickerDivider, DataroomPickerEmptyLine } from "./dataroom-picker-parts";

const NAMES: Record<string, string> = { "org-root": "Organization", legal: "Legal", contracts: "Contracts" };

const meta = {
  title: "Features/Dataroom/DataroomPickerParts",
  component: DataroomPickerBreadcrumb,
  args: { path: ["org-root", "legal", "contracts"], nameOf: (id: string) => NAMES[id] ?? id, onClimb: () => {} },
  decorators: [
    (Story) => (
      <div className="w-[360px] rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] py-1 shadow-elevation-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DataroomPickerBreadcrumb>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The pieces the dataroom pickers share: the breadcrumb back up the tree, a divider, and an empty line. */
export const Together: Story = {
  render: (args) => (
    <>
      <DataroomPickerBreadcrumb {...args} />
      <DataroomPickerDivider />
      <DataroomPickerEmptyLine>This folder is empty.</DataroomPickerEmptyLine>
    </>
  ),
};
