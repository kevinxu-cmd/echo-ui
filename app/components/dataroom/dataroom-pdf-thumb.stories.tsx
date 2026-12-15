import type { Meta, StoryObj } from "@storybook/react-vite";

import { PdfPageThumb } from "./dataroom-pdf-thumb";
import { STORY_PDF_URL } from "./dataroom-story-fixtures";

const meta = {
  title: "Features/Dataroom/PdfPageThumb",
  component: PdfPageThumb,
  args: {
    previewUrl: STORY_PDF_URL,
    fallbackClassName: "bg-[var(--accent-red-tint)] text-[var(--accent-red)]",
    className: "h-[200px] w-[160px] rounded-[8px] border border-solid border-[var(--border-subtle)]",
  },
} satisfies Meta<typeof PdfPageThumb>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A PDF's first page as a card thumbnail, drawn by pdf.js once it scrolls into view. */
export const Default: Story = {};

/** A PDF that cannot be read falls back to the file kind's icon. */
export const Fallback: Story = { args: { previewUrl: "data:application/pdf;base64,AAAA" } };
