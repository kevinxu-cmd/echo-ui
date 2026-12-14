// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  ChatMentionPopover,
  mentionOptionId,
  nextMentionIndex,
  type ChatMentionPopoverProps,
} from "./chat-mention-popover";
import type { MentionItem } from "./chat-mention-core";

const ITEMS: MentionItem[] = [
  { kind: "folder", id: "q3", name: "Q3", parentName: "Finance" },
  { kind: "file", id: "f1", name: "Q3-Report.pdf", parentName: "Finance" },
];

function setup(over: Partial<ChatMentionPopoverProps> = {}) {
  const anchorRef = createRef<HTMLDivElement>();
  const props = {
    open: true,
    items: ITEMS,
    activeIndex: 0,
    onActiveIndexChange: vi.fn(),
    onAccept: vi.fn(),
    anchorRef,
    listboxId: "mentions",
    ...over,
  };
  render(
    <div ref={anchorRef}>
      <ChatMentionPopover {...props} />
    </div>,
  );
  return props;
}

describe("nextMentionIndex", () => {
  it.each([
    [0, 1, 3, 1],
    [2, 1, 3, 0],
    [0, -1, 3, 2],
    [0, 1, 0, 0],
  ])("from %i by %i in %i rows lands on %i", (current, step, length, expected) => {
    expect(nextMentionIndex(current, step, length)).toBe(expected);
  });
});

describe("ChatMentionPopover", () => {
  it("accepts a row on click", async () => {
    const props = setup();
    await userEvent.click(screen.getByRole("option", { name: /Q3-Report\.pdf/ }));
    expect(props.onAccept).toHaveBeenCalledWith(ITEMS[1]);
  });

  it("reports the empty case", () => {
    setup({ items: [] });
    expect(screen.getByText("No files or folders match")).toBeInTheDocument();
  });

  it("gives the listbox and every row the id the composer's aria-activedescendant points at", () => {
    setup({ listboxId: "mentions" });
    expect(screen.getByRole("listbox")).toHaveAttribute("id", "mentions");
    const options = screen.getAllByRole("option");
    expect(options.map((o) => o.id)).toEqual([mentionOptionId("mentions", 0), mentionOptionId("mentions", 1)]);
    expect(options[0].id).not.toBe(options[1].id);
  });
});
