import type { Meta, StoryObj } from "@storybook/react-vite";

import { STORY_SHEET_LIST, stubDocumentApi } from "./document-api-story-stub";
import { SheetGrid } from "./sheet-grid";

const meta = {
  title: "Features/Dataroom/SheetGrid",
  component: SheetGrid,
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
} satisfies Meta<typeof SheetGrid>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A spreadsheet's table as the dataroom read it, one tab per sheet; edit a cell to correct the reading. */
export const Default: Story = {};

/** A cited cell highlighted. */
export const Highlighted: Story = { args: { initialSheet: 1, highlightCells: [[4, "40ft"]] } };
