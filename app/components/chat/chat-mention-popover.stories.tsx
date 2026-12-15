import { useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import type { MentionItem } from "./chat-mention-core";
import { ChatMentionPopover } from "./chat-mention-popover";

const ITEMS: MentionItem[] = [
  { kind: "folder", id: "legal", name: "Legal", parentName: null },
  { kind: "file", id: "msa", name: "Master services agreement.pdf", parentName: "Legal" },
  { kind: "file", id: "memo", name: "Q3 board memo.md", parentName: "Finance" },
  { kind: "file", id: "pricing", name: "Pricing model.csv", parentName: "Finance" },
];

function Mention() {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(1);
  return (
    <div className="flex h-[300px] w-[560px] items-end">
      <div
        ref={anchorRef}
        className="w-full rounded-[16px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-4 py-3 text-body text-[var(--text-primary)]"
      >
        Summarize the termination terms in @ma
      </div>
      <ChatMentionPopover
        open
        items={ITEMS}
        activeIndex={active}
        onActiveIndexChange={setActive}
        onAccept={() => {}}
        anchorRef={anchorRef}
        listboxId="mention-listbox"
      />
    </div>
  );
}

const meta = {
  title: "Features/Chat/ChatMentionPopover",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** Typing @ in the composer lists matching files and folders above it; focus stays in the text. */
export const Default: Story = { render: () => <Mention /> };
