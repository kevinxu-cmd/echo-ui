import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CheckMessage } from "./canvas-check-messages-logic";
import { CHECK_MESSAGES_DISMISS_MS, WorkflowCheckMessages } from "./canvas-check-messages";

const READY: CheckMessage[] = [{ kind: "ready", key: "ready" }];
const NODE_NOTE: CheckMessage[] = [
  {
    kind: "note",
    key: "issue-1",
    text: "Agent_1 has no agent selected. Pick one in its panel.",
    node: { kind: "agent", id: "a1" },
    blocking: true,
  },
];

function renderMessages(over: Partial<Parameters<typeof WorkflowCheckMessages>[0]> = {}) {
  const props = {
    state: "ready" as const,
    nonce: 1,
    messages: READY,
    onFocusNode: vi.fn(),
    onRun: vi.fn(),
    ...over,
  };
  return { ...render(<WorkflowCheckMessages {...props} />), props };
}

describe("WorkflowCheckMessages", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders nothing while idle or checking", () => {
    for (const state of ["idle", "checking"] as const) {
      const { unmount } = renderMessages({ state, messages: NODE_NOTE });
      expect(screen.queryByRole("status")).toBeNull();
      unmount();
    }
  });

  it("shows the ready pill and routes Run", () => {
    const { props } = renderMessages();
    expect(screen.getByText("Ready to run")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(props.onRun).toHaveBeenCalledTimes(1);
  });

  it("flies the canvas to a note's node on click", () => {
    const { props } = renderMessages({ state: "issues", messages: NODE_NOTE });
    fireEvent.click(
      screen.getByRole("button", { name: "Agent_1 has no agent selected. Pick one in its panel." }),
    );
    expect(props.onFocusNode).toHaveBeenCalledWith("agent", "a1");
  });

  it("renders blocking notes as errors and advisories as info", () => {
    renderMessages({
      state: "issues",
      messages: [
        ...NODE_NOTE,
        { kind: "note", key: "warn-1", text: "merge m1 has one input", node: null, blocking: false },
      ],
    });
    expect(
      screen.getByRole("button", { name: "Agent_1 has no agent selected. Pick one in its panel." }),
    ).toHaveAttribute("data-tone", "error");
    expect(screen.getByText("merge m1 has one input")).toHaveAttribute("data-tone", "info");
  });

  it("auto-dismisses after 10 seconds", () => {
    renderMessages();
    expect(screen.getByText("Ready to run")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(CHECK_MESSAGES_DISMISS_MS - 1);
    });
    expect(screen.getByText("Ready to run")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByText("Ready to run")).toBeNull();
  });

  it("re-shows a dismissed verdict when the check is pressed again", () => {
    const { rerender, props } = renderMessages();
    act(() => {
      vi.advanceTimersByTime(CHECK_MESSAGES_DISMISS_MS);
    });
    expect(screen.queryByText("Ready to run")).toBeNull();
    rerender(<WorkflowCheckMessages {...props} nonce={2} />);
    expect(screen.getByText("Ready to run")).toBeInTheDocument();
  });

  it("holds the verdict open while hovered, then restarts the clock", () => {
    renderMessages();
    const status = screen.getByRole("status");
    act(() => {
      vi.advanceTimersByTime(CHECK_MESSAGES_DISMISS_MS - 1000);
    });
    fireEvent.mouseEnter(status);
    act(() => {
      vi.advanceTimersByTime(CHECK_MESSAGES_DISMISS_MS * 2);
    });
    expect(screen.getByText("Ready to run")).toBeInTheDocument();
    fireEvent.mouseLeave(status);
    act(() => {
      vi.advanceTimersByTime(CHECK_MESSAGES_DISMISS_MS);
    });
    expect(screen.queryByText("Ready to run")).toBeNull();
  });

  it("holds the verdict open while a pill has keyboard focus", () => {
    renderMessages();
    const button = screen.getByRole("button", { name: "Run" });
    fireEvent.focus(button);
    act(() => {
      vi.advanceTimersByTime(CHECK_MESSAGES_DISMISS_MS * 2);
    });
    expect(screen.getByText("Ready to run")).toBeInTheDocument();
  });

  it("renders nothing when the verdict has no messages", () => {
    renderMessages({ messages: [] });
    expect(screen.queryByRole("status")).toBeNull();
  });
});
