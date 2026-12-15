import type { Meta, StoryObj } from "@storybook/react-vite";

import { DataroomRagSettings } from "./dataroom-rag-settings";
import { STORY_EMBEDDING_MODELS, STORY_RAG_CONFIG } from "./dataroom-story-fixtures";

const meta = {
  title: "Features/Dataroom/RagSettings",
  component: DataroomRagSettings,
  args: { config: STORY_RAG_CONFIG, embeddingModels: STORY_EMBEDDING_MODELS, onSave: () => {} },
  decorators: [
    (Story) => (
      <div className="w-[328px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DataroomRagSettings>;
export default meta;

type Story = StoryObj<typeof meta>;

/** How a folder's files are chunked and embedded, in the quick view's column width. */
export const Default: Story = {};
