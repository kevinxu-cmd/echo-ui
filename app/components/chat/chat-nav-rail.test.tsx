// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatNavRail } from "./chat-nav-rail";
import {
  CARD_EDGE_INSET,
  CARD_GAP,
  CARD_MAX_WIDTH,
  CARD_MIN_WIDTH,
  PITCH_REST,
  RAIL_GAP,
  RAIL_WIDTH,
  SCROLL_JUMP_MAX_MS,
  SCROLLBAR_ZONE,
  cardPlacement,
  cardTop,
  deriveTurns,
  findActiveIndex,
  railGeometry,
  scrollJumpDuration,
  transcriptScrollbarInset,
  truncateText,
  type ChatNavTurn,
} from "./chat-nav-rail-core";
import type { Message } from "~/types/message";

beforeAll(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  );
});

const msg = (id: string, role: "user" | "assistant", content: string, pruned = false): Message => ({
  id,
  role,
  content,
  _creationTime: 0,
  pruned,
});

describe("deriveTurns", () => {
  it.each([
    [
      "pairs each prompt with the first reply after it",
      [
        msg("u1", "user", "First question"),
        msg("a1", "assistant", "First answer"),
        msg("a2", "assistant", "Follow-up detail"),
        msg("u2", "user", "Second question"),
        msg("a3", "assistant", "Second answer"),
      ],
      [
        { id: "u1", prompt: "First question", replyPreview: "First answer" },
        { id: "u2", prompt: "Second question", replyPreview: "Second answer" },
      ],
    ],
    [
      "ignores replies before the first prompt",
      [msg("a0", "assistant", "Greeting"), msg("u1", "user", "Hi")],
      [{ id: "u1", prompt: "Hi", replyPreview: "" }],
    ],
    ["keeps pruned prompts", [msg("u1", "user", "Old", true)], [{ id: "u1", prompt: "Old", replyPreview: "" }]],
  ])("%s", (_name, messages, expected) => {
    expect(deriveTurns(messages)).toEqual(expected);
  });
});

describe("rail layout math", () => {
  it.each([
    [10, 400, { pitch: PITCH_REST, compressed: false }],
    [100, 400, { pitch: 4, compressed: true }],
    [0, 400, { pitch: PITCH_REST, compressed: false }],
  ])("railGeometry(%i turns, %ipx)", (turns, height, expected) => {
    expect(railGeometry(turns, height)).toEqual(expected);
  });

  it.each([
    [[], 0, -1],
    [[0, 500, 1000], 450, 1],
    [[300, 900], 0, 0],
  ])("findActiveIndex(%j, scrollTop %i)", (anchors, scrollTop, expected) => {
    expect(findActiveIndex(anchors, scrollTop, 600)).toBe(expected);
  });

  it.each([
    ["classic scrollbar", 100, 11, { marginRight: -SCROLLBAR_ZONE, paddingRight: SCROLLBAR_ZONE - 11 }],
    ["overlay scrollbar", 100, 0, { marginRight: -SCROLLBAR_ZONE, paddingRight: SCROLLBAR_ZONE }],
    ["narrow gutter", 8, 11, { marginRight: -8, paddingRight: 0 }],
    ["no gutter", 0, 11, { marginRight: 0, paddingRight: 0 }],
    ["scrollbar wider than the zone", 100, SCROLLBAR_ZONE + 4, { marginRight: -SCROLLBAR_ZONE, paddingRight: 0 }],
  ])("transcriptScrollbarInset keeps the scrollbar clear of text with a %s", (_name, gutter, bar, expected) => {
    expect(transcriptScrollbarInset(gutter, bar)).toEqual(expected);
  });

  it.each([
    [0.5, 0],
    [50_000, SCROLL_JUMP_MAX_MS],
  ])("scrollJumpDuration(%s) is %s", (distance, expected) => {
    expect(scrollJumpDuration(distance)).toBe(expected);
    expect(scrollJumpDuration(-distance)).toBe(expected);
  });

  it.each([
    ["a  b\n c", 100, "a b c"],
    ["x".repeat(10), 5, "xxxx…"],
  ])("truncateText(%j, %i)", (text, max, expected) => {
    expect(truncateText(text, max)).toBe(expected);
  });

  const overhead = RAIL_GAP + RAIL_WIDTH + CARD_GAP + CARD_EDGE_INSET;
  it.each([
    [overhead + CARD_MAX_WIDTH + 100, { side: "right", maxWidth: CARD_MAX_WIDTH }],
    [overhead + CARD_MIN_WIDTH + 40, { side: "right", maxWidth: CARD_MIN_WIDTH + 40 }],
    [overhead + CARD_MIN_WIDTH, { side: "right", maxWidth: CARD_MIN_WIDTH }],
    [overhead + CARD_MIN_WIDTH - 1, { side: "left", maxWidth: CARD_MAX_WIDTH }],
  ])("cardPlacement(%i) never clips the card", (gutter, expected) => {
    expect(cardPlacement(gutter)).toEqual(expected);
  });

  it.each([
    ["centred when there is room", 100, 80, 200, 600, 60],
    ["overflows the rail top for an early tick", 6, 80, 120, 600, -34],
    ["clamped at the top edge", 4, 80, 200, 200, 0],
    ["clamped at the bottom edge", 196, 80, 200, 200, 120],
    ["pinned to the top when taller than the space", 50, 400, 100, 200, -50],
  ])("cardTop: %s", (_name, center, height, railHeight, available, expected) => {
    expect(cardTop(center, height, railHeight, available)).toBe(expected);
  });
});

function renderRail(turns: ChatNavTurn[]) {
  const scrollRef = createRef<HTMLDivElement>();
  const utils = render(
    <div>
      <div ref={scrollRef}>
        <div>
          {turns.map((t) => (
            <div key={t.id} data-message-id={t.id} />
          ))}
        </div>
      </div>
      <ChatNavRail turns={turns} scrollContainerRef={scrollRef} />
    </div>,
  );
  return { scrollRef, ...utils };
}

const demoTurns: ChatNavTurn[] = [
  { id: "u1", prompt: "First question", replyPreview: "First answer" },
  { id: "u2", prompt: "Second question", replyPreview: "" },
  { id: "u3", prompt: "Third question", replyPreview: "Third answer" },
];

describe("ChatNavRail", () => {
  it("renders nothing below two turns", () => {
    renderRail(demoTurns.slice(0, 1));
    expect(screen.queryByRole("navigation", { name: "Conversation" })).toBeNull();
  });

  it("scrolls the container to the turn anchor on click", async () => {
    const user = userEvent.setup();
    const { scrollRef } = renderRail(demoTurns);
    const scrollTo = vi.fn();
    scrollRef.current!.scrollTo = scrollTo as unknown as HTMLDivElement["scrollTo"];
    await user.click(screen.getByRole("button", { name: "Jump to: Second question" }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  it("moves focus between ticks with arrow keys", async () => {
    const user = userEvent.setup();
    renderRail(demoTurns);
    const buttons = screen.getAllByRole("button");
    act(() => buttons[0].focus());
    await user.keyboard("{ArrowDown}");
    expect(buttons[1]).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(buttons[0]).toHaveFocus();
  });

  it("shows the preview card for the focused tick and hides it on blur", async () => {
    renderRail(demoTurns);
    const buttons = screen.getAllByRole("button");
    fireEvent.focus(buttons[1]);
    expect(await screen.findByText("Second question")).toBeInTheDocument();
    fireEvent.blur(buttons[1]);
    await waitFor(() => expect(screen.queryByText("Second question")).toBeNull());
  });
});

// Click-to-jump glide: a hand-driven scrollTop animation (native smooth scroll
// cannot be tuned), strongly eased out, yielding to the user's own scroll
// mid-flight. Frames are flushed by hand with explicit timestamps.
describe("ChatNavRail click glide", () => {
  let rafQueue: FrameRequestCallback[] = [];

  const flushFrame = (now: number) => {
    const due = rafQueue;
    rafQueue = [];
    act(() => {
      for (const cb of due) cb(now);
    });
  };

  beforeEach(() => {
    rafQueue = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => rafQueue.push(cb));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
  });

  afterEach(() => {
    // Restore the file-wide no-hover, motion-allowed matchMedia stub.
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    );
  });

  it("glides scrollTop to the anchor, front-loading the travel and settling exactly on target", () => {
    const { scrollRef } = renderRail(demoTurns);
    const container = scrollRef.current!;
    container.scrollTop = 500; // jsdom anchors all sit at 0, so the jump target is 0
    const scrollTo = vi.fn();
    container.scrollTo = scrollTo as unknown as HTMLDivElement["scrollTo"];

    fireEvent.click(screen.getAllByRole("button")[0]);
    expect(scrollTo).not.toHaveBeenCalled(); // animated path, not a native jump

    const duration = scrollJumpDuration(500);
    flushFrame(0); // baseline frame captures the start timestamp
    expect(container.scrollTop).toBe(500);
    flushFrame(duration / 2);
    expect(container.scrollTop).toBeGreaterThan(0);
    expect(container.scrollTop).toBeLessThan(100); // strong ease-out: mostly there already
    flushFrame(duration + 16);
    expect(container.scrollTop).toBe(0);
  });

  it("yields to the user: scrolling mid-glide cancels the animation", () => {
    const { scrollRef } = renderRail(demoTurns);
    const container = scrollRef.current!;
    container.scrollTop = 500;
    container.scrollTo = vi.fn() as unknown as HTMLDivElement["scrollTo"];

    fireEvent.click(screen.getAllByRole("button")[0]);
    const duration = scrollJumpDuration(500);
    flushFrame(0);
    flushFrame(duration / 4);
    container.scrollTop = 400; // the user wheels away mid-glide
    flushFrame(duration / 2);
    expect(container.scrollTop).toBe(400); // the glide stopped writing
    flushFrame(duration + 16);
    expect(container.scrollTop).toBe(400); // and never resumed
  });

  it("jumps instantly under prefers-reduced-motion", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    const { scrollRef } = renderRail(demoTurns);
    const container = scrollRef.current!;
    container.scrollTop = 500;
    const scrollTo = vi.fn();
    container.scrollTo = scrollTo as unknown as HTMLDivElement["scrollTo"];
    fireEvent.click(screen.getAllByRole("button")[0]);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
  });
});
