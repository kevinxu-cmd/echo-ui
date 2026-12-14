// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ChatReplyPending } from "./chat-reply-pending";

describe("ChatReplyPending", () => {
  it("shows only the animated logo when the turn has no reasoning", () => {
    render(<ChatReplyPending thinkingLabel="Thinking…" waitingLabel="Waiting for reply" />);
    const status = screen.getByRole("status", { name: "Waiting for reply" });
    expect(status.querySelector('[data-paused="false"] .wave')).toBeInTheDocument();
    expect(screen.queryByText("Thinking…")).not.toBeInTheDocument();
  });

  it("shows the animated logo with the thinking label once reasoning streams in", () => {
    render(
      <ChatReplyPending reasoning="Let me check" thinkingLabel="Thinking…" waitingLabel="Waiting for reply" />,
    );
    const status = screen.getByRole("status");
    expect(status.querySelector('[data-paused="false"] .wave')).toBeInTheDocument();
    expect(status).toHaveTextContent("Thinking…");
  });
});
