// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { ChatRecents } from "./chat-recents";
import type { ChatRecentRow } from "~/lib/chat-recents";

function row(over: Partial<ChatRecentRow> = {}): ChatRecentRow {
  return {
    id: "c1",
    title: "Ticket 8841 escalation",
    agentName: "Support Triage",
    iconName: "headset",
    color: "#3b76f6",
    updatedAt: Date.now(),
    ...over,
  };
}

function renderRecents(rows: ChatRecentRow[]) {
  render(
    <MemoryRouter>
      <ChatRecents rows={rows} onSeeAll={vi.fn()} shortcutHint="⌘K" />
    </MemoryRouter>,
  );
}

describe("ChatRecents", () => {
  it("links each row at its thread, untitled chats included", () => {
    renderRecents([row(), row({ id: "c2", title: null, agentName: null })]);
    expect(screen.getByRole("link", { name: /Ticket 8841 escalation/ })).toHaveAttribute("href", "/chat/c1");
    expect(screen.getByRole("link", { name: /Untitled/ })).toHaveAttribute("href", "/chat/c2");
  });

  it("shows the empty state and still offers See all chats", () => {
    renderRecents([]);
    expect(screen.getByText("Your chats will show up here.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /See all chats/ })).toBeInTheDocument();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});
