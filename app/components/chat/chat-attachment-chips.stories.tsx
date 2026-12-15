import type { Meta, StoryObj } from "@storybook/react-vite";

import { ChatAttachmentChips } from "./chat-attachment-chips";

const meta = {
  title: "Features/Chat/ChatAttachmentChips",
  component: ChatAttachmentChips,
  args: {
    files: [
      { id: "a", filename: "Q3-renewals.xlsx" },
      { id: "b", filename: "Master services agreement - signed.pdf" },
      { id: "c", filename: "pricing-notes.md" },
    ],
    onRemove: () => {},
  },
  decorators: [
    (Story) => (
      <div className="w-[560px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChatAttachmentChips>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Files staged above the composer's text box, each with its own remove button. */
export const Default: Story = {};
