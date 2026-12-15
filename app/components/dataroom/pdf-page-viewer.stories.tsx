import type { Meta, StoryObj } from "@storybook/react-vite";

import { documentPdfUrls } from "~/utils/pdf-page-viewer";
import { stubDocumentApi } from "./document-api-story-stub";
import { PdfPageViewer } from "./pdf-page-viewer";

const meta = {
  title: "Features/Dataroom/PdfPageViewer",
  component: PdfPageViewer,
  args: { urls: documentPdfUrls("doc-1"), title: "Master services agreement.pdf" },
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
} satisfies Meta<typeof PdfPageViewer>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A stored PDF's pages, rendered by the server and scrolled in place. */
export const Default: Story = {};

/** Zoomed in. */
export const Zoomed: Story = { args: { zoom: 1.5 } };
