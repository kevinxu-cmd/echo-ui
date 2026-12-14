import type { Meta, StoryObj } from "@storybook/react-vite";

import { AlignmentGoldenTester } from "./alignment-golden-tester";

const meta = {
  title: "Features/Agent/AlignmentGoldenTester",
  component: AlignmentGoldenTester,
  decorators: [(Story) => <div className="flex h-[520px] w-[640px] flex-col"><Story /></div>],
  args: { draftId: "draft-1", versionId: "v1", initialCases: [] },
} satisfies Meta<typeof AlignmentGoldenTester>;
export default meta;

type Story = StoryObj<typeof meta>;

/** No cases yet: the empty state points at Agent Builder and offers Add case. */
export const Empty: Story = {};

/** An earlier, read-only version with no cases saved. */
export const EmptyReadOnly: Story = { args: { readOnly: true } };
