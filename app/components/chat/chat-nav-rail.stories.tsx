import { useRef } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { ChatNavRail } from "./chat-nav-rail";
import type { ChatNavTurn } from "./chat-nav-rail-core";

const TURNS: ChatNavTurn[] = [
  ["What is the liability cap in the Northwind MSA?", "Section 11.1 caps liability at the fees paid in the prior twelve months."],
  ["Does that cap cover data breaches?", "No. Section 11.3 carves out breaches of the data protection addendum."],
  ["When does the agreement renew?", "It renews each January 1 unless either side gives 60 days' notice."],
  ["Who can terminate for convenience?", "Only Northwind, with 90 days' written notice under section 14.2."],
  ["Summarize the indemnity terms.", "Each side indemnifies the other for third-party IP claims and gross negligence."],
  ["Which of these differ from our standard terms?", "The breach carve-out and the one-sided termination right."],
].map(([prompt, replyPreview], i) => ({ id: `turn-${i + 1}`, prompt, replyPreview }));

function Transcript() {
  const scrollRef = useRef<HTMLDivElement>(null);
  return (
    // The rail measures the stage around the transcript column for its gutter.
    <div className="flex h-[520px] w-[920px] justify-center">
      <div className="relative h-full w-[560px]">
        <div ref={scrollRef} className="flex h-full flex-col gap-6 overflow-y-auto pr-2">
          {TURNS.map((turn) => (
            <div key={turn.id} data-message-id={turn.id} className="flex flex-col gap-3">
              <p className="self-end rounded-[14px] bg-[var(--bg-secondary)] px-3 py-2 text-body text-[var(--text-primary)]">
                {turn.prompt}
              </p>
              <p className="text-body leading-relaxed text-[var(--text-primary)]">{turn.replyPreview}</p>
            </div>
          ))}
        </div>
        <ChatNavRail turns={TURNS} scrollContainerRef={scrollRef} />
      </div>
    </div>
  );
}

const meta = {
  title: "Features/Chat/ChatNavRail",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** One tick per turn beside the transcript; hover the rail to see each prompt, click a tick to jump to it. */
export const Default: Story = { render: () => <Transcript /> };
