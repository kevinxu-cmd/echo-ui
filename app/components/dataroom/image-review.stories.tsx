import type { Meta, StoryObj } from "@storybook/react-vite";

import { ImagePane, ImageReviewDialog } from "./image-review";
import { stubDocumentApi } from "./document-api-story-stub";

const meta = {
  title: "Features/Dataroom/ImageReview",
  // A dialog fixed to the viewport has no height of its own to size the preview by.
  parameters: { docs: { story: { height: 640 } } },
  decorators: [
    (Story) => {
      stubDocumentApi();
      return <Story />;
    },
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** An image whose reading needs checking, with the marked items listed beside it. */
export const ImageReview: Story = {
  render: () => (
    <ImageReviewDialog
      documentId="doc-1"
      queue={[
        {
          id: "img-1",
          page: 10,
          kind: "table",
          bbox: [0, 0, 100, 100],
          text: "Order: 812-44120937\nShip to: Northwind, Pier 4",
          editable: true,
          text_source: "llm",
          ocr_confidence: 0.75,
          ocr_text: "Order 812-44128937",
          llm_model: "claude-opus-5-5",
          needs_review: true,
          review_items: [
            { kind: "uncertain", text: "44120937", note: "the 0 could be 8", box: [0.38, 0.075, 0.6, 0.11] },
            { kind: "mismatch", text: "Pier 4", note: "the scan read a 9", ocr: "Pier 9", box: [0.48, 0.12, 0.62, 0.155] },
          ],
          reviewed_at: null,
          content_version: 1,
        },
      ]}
      canEdit
      contentVersion={1}
      onUpdated={() => {}}
      onClose={() => {}}
    />
  ),
};

/** The page picture did not load: the pane says so and offers to try again instead of spinning. */
export const ImageLoadFailed: Story = {
  render: () => (
    <div className="grid h-[480px] w-[560px]">
      {/* A data URI that cannot decode fails without a network request (and its console noise). */}
      <ImagePane src="data:image/png;base64,AAAA" alt="Page 10" markers={[]} active={null} />
    </div>
  ),
};
