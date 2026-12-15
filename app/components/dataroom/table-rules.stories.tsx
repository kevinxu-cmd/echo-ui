import type { Meta, StoryObj } from "@storybook/react-vite";

import { stubDocumentApi } from "./document-api-story-stub";
import { TableRulesPanel } from "./table-rules";

const meta = {
  title: "Features/Dataroom/TableRulesPanel",
  component: TableRulesPanel,
  args: { documentId: "doc-1", number: 1, canEdit: true },
  decorators: [
    (Story) => {
      stubDocumentApi();
      return (
        <div className="w-[560px]">
          <Story />
        </div>
      );
    },
  ],
} satisfies Meta<typeof TableRulesPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** What each column means and the rules for reading the table, in plain language. */
export const Default: Story = {};

/** For someone who can read but not edit the rules. */
export const ReadOnly: Story = { args: { canEdit: false } };
