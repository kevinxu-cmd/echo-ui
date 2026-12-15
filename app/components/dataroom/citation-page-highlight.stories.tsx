import type { Meta, StoryObj } from "@storybook/react-vite";

import { CitationPageHighlight } from "./citation-page-highlight";
import { stubDocumentApi } from "./document-api-story-stub";

const meta = {
  title: "Features/Dataroom/CitationPageHighlight",
  component: CitationPageHighlight,
  args: {
    documentId: "doc-1",
    title: "Master services agreement.pdf",
    zoom: 1,
    // Boxes in PDF points around the Term clause on page 1.
    span: { page: 1, start: 0, end: 80, boxes: [{ x0: 68, y0: 124, x1: 548, y1: 142 }] },
  },
  decorators: [
    (Story) => {
      stubDocumentApi();
      return (
        <div className="flex h-[560px] w-[640px] flex-col">
          <Story />
        </div>
      );
    },
  ],
} satisfies Meta<typeof CitationPageHighlight>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A citation opened on its PDF page, with the cited passage highlighted. */
export const Default: Story = {};
