import type { Meta, StoryObj } from "@storybook/react-vite";

import { FilePreviewOverlay, RunFilePreviewSection } from "./run-file-preview-panel";

const INVOICE = {
  filename: "invoice-4471.csv",
  content_type: "text/csv",
  encoding: "utf-8",
  content: "line,description,amount\n1,Ocean freight Shanghai to Sydney,9800.00\n2,Port handling,1480.00\n3,Customs clearance,1200.00",
  size_bytes: 128,
};

const meta = {
  title: "Features/Workflow/Run/RunFilePreview",
  component: RunFilePreviewSection,
  args: { input: { invoice: INVOICE } },
  decorators: [
    (Story) => (
      <div className="w-[380px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RunFilePreviewSection>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The files a run started with, each opening a full preview. */
export const Section: Story = {};

/** The full-screen preview of one file. */
export const Overlay: Story = {
  parameters: { docs: { story: { height: 480 } } },
  render: () => (
    <FilePreviewOverlay
      file={{ filename: INVOICE.filename, contentType: INVOICE.content_type, content: INVOICE.content, encoding: "utf-8" }}
      onClose={() => {}}
    />
  ),
};
