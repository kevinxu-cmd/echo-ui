import type { Meta, StoryObj } from "@storybook/react-vite";

import { DataroomQuickView } from "./dataroom-quick-view";
import { STORY_EMBEDDING_MODELS, STORY_FILES, STORY_FOLDERS, STORY_RAG_CONFIG } from "./dataroom-story-fixtures";

const meta = {
  title: "Features/Dataroom/QuickView",
  component: DataroomQuickView,
  args: {
    resource: STORY_FILES[0],
    folderFiles: [],
    folders: STORY_FOLDERS,
    ragConfig: STORY_RAG_CONFIG,
    embeddingModels: STORY_EMBEDDING_MODELS,
    onRagSave: () => null,
    onOpenFull: () => {},
    onResourceAction: () => {},
    onClose: () => {},
  },
  decorators: [
    (Story) => (
      <div className="relative h-[760px] w-[420px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DataroomQuickView>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The side panel for a selected file: its preview, details, and actions. */
export const File: Story = {};

/** A selected folder, with its chunking settings. */
export const Folder: Story = { args: { resource: STORY_FOLDERS[0], folderFiles: STORY_FILES.slice(0, 3) } };
