import type { Meta, StoryObj } from "@storybook/react-vite";

import { DocumentTextDialog } from "./document-text";
import { ImagePane, ImageReviewDialog } from "./image-review";

const PAGE_TEXT =
  "Master services agreement\n\n1. Term. This agreement starts on the effective date and runs for twelve months.\n\n2. Fees. Fees are invoiced monthly in arrears and are due within thirty days.";

const svgSrc = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

// Pictures of white paper pages (content, not UI colour) for the page and image endpoints,
// which Storybook does not serve. The image's words sit under ImageReview's two marker boxes.
const PAGE_SCAN = svgSrc(
  `<svg xmlns="http://www.w3.org/2000/svg" width="612" height="792" viewBox="0 0 612 792" font-family="serif" font-size="12">
    <rect width="612" height="792" fill="white"/>
    <text x="72" y="96" font-size="18">Master services agreement</text>
    <text x="72" y="136">1. Term. This agreement starts on the effective date and runs for twelve months.</text>
    <text x="72" y="168">2. Fees. Fees are invoiced monthly in arrears and are due within thirty days.</text>
  </svg>`,
);
const IMAGE_SCAN = svgSrc(
  `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1040" viewBox="0 0 800 1040" font-family="monospace" font-size="34">
    <rect width="800" height="1040" fill="white"/>
    <text x="304" y="106" text-anchor="end">Order: 812-</text>
    <text x="304" y="106" textLength="176">44120937</text>
    <text x="20" y="153" textLength="344">Ship to: Northwind,</text>
    <text x="384" y="153" textLength="112">Pier 4</text>
  </svg>`,
);

let documentApiStubbed = false;

/**
 * Stands in for the document API: reads succeed, every save fails, so a story
 * can show the save error without a backend, and the page and image endpoints
 * answer with a picture. Any other request passes through, so a story opened
 * after this one in the same preview is unaffected.
 */
function stubDocumentApi() {
  if (documentApiStubbed) return;
  documentApiStubbed = true;
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!/\/api\/document-(pages|images)\//.test(url)) return realFetch(input, init);
    if (init?.method === "PATCH") return new Response("{}", { status: 500 });
    if (url.includes("/api/document-pages/")) {
      return Response.json({
        available: true,
        can_edit: true,
        pages: [{ page: 1, width: 612, height: 792, text: PAGE_TEXT, passages: [], reread_options: [] }],
      });
    }
    return Response.json({ can_edit: true, reingest_pending: null, items: [] });
  };
  // React sets an <img>'s src twice, through setAttribute and then the src property (so onLoad
  // fires for a cached image), so the two image endpoints are swapped in both places.
  const scanFor = (src: string) =>
    src.startsWith("/api/document-page/") ? PAGE_SCAN : src.startsWith("/api/document-image/") ? IMAGE_SCAN : src;
  const realSetAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function setAttribute(this: Element, name: string, value: string) {
    const swapped = this instanceof HTMLImageElement && name === "src" ? scanFor(String(value)) : value;
    return realSetAttribute.call(this, name, swapped);
  };
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!;
  Object.defineProperty(HTMLImageElement.prototype, "src", {
    ...src,
    set(this: HTMLImageElement, value: string) {
      src.set!.call(this, scanFor(String(value)));
    },
  });
}

/** The document's text and image review dialogs, which render inside the preview lightbox. */
const meta = {
  title: "Features/Dataroom/TextReview",
  decorators: [
    (Story) => {
      stubDocumentApi();
      return <Story />;
    },
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** Edit the page and save: the save fails and the error shows under the text. */
export const DocumentText: Story = {
  render: () => <DocumentTextDialog documentId="doc-1" fileName="Master services agreement.pdf" onClose={() => {}} />,
};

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
