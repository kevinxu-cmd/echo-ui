import type { Meta, StoryObj } from "@storybook/react-vite";

import { DataroomSqlKnowledgePanel } from "./dataroom-sql-knowledge-panel";
import { stubDocumentApi } from "./document-api-story-stub";

const meta = {
  title: "Features/Dataroom/SqlKnowledgePanel",
  component: DataroomSqlKnowledgePanel,
  args: { open: true, onClose: () => {} },
  decorators: [
    (Story) => {
      stubDocumentApi();
      return (
        <div className="flex h-[560px]">
          <Story />
        </div>
      );
    },
  ],
} satisfies Meta<typeof DataroomSqlKnowledgePanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The questions agents answered with SQL and someone verified, kept so later answers reuse them. */
export const Default: Story = {};
