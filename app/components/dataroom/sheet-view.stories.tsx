import type { Meta, StoryObj } from "@storybook/react-vite";

import { STORY_SHEET_LIST, stubDocumentApi } from "./document-api-story-stub";
import { SheetView } from "./sheet-view";

const meta = {
  title: "Features/Dataroom/SheetView",
  component: SheetView,
  args: { documentId: "doc-1", list: STORY_SHEET_LIST, onList: () => {}, onReload: () => {} },
  decorators: [
    (Story) => {
      stubDocumentApi();
      return (
        <div className="flex h-[420px] w-[720px] flex-col">
          <Story />
        </div>
      );
    },
  ],
} satisfies Meta<typeof SheetView>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The sheet as it looks in the original file: merged title, colored header, column widths. */
export const Default: Story = {};

/** A cited cell highlighted at its place in the sheet. */
export const Highlighted: Story = { args: { initialSheet: 1, highlightCells: [[4, "40ft"]] } };
