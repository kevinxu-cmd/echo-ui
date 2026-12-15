import type { Meta, StoryObj } from "@storybook/react-vite";

import { DataroomPreviewOverlay } from "./dataroom-preview-overlay";
import { STORY_FILES } from "./dataroom-story-fixtures";

const meta = {
  title: "Features/Dataroom/PreviewOverlay",
  component: DataroomPreviewOverlay,
  args: {
    file: STORY_FILES[0]!,
    onClose: () => {},
    onSelectFile: () => {},
    rootTabLabel: "Dataroom",
    rootTabHref: "/dataroom",
    navigationFiles: STORY_FILES,
  },
  parameters: { docs: { story: { height: 640 } } },
} satisfies Meta<typeof DataroomPreviewOverlay>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A file opened full screen over the dataroom, with arrows to step through the folder. */
export const Markdown: Story = {};

/** A citation opened on its passage, which flashes yellow and fades. */
export const CitedPhrase: Story = { args: { file: STORY_FILES[3]!, citationHighlightPhrase: "SSO before the pilot" } };
