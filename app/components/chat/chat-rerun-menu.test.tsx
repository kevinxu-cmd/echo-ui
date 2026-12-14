// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ChatRerunMenu, type RerunAgent } from "./chat-rerun-menu";

const AGENTS: RerunAgent[] = [
  { id: "finance", name: "Finance", iconName: "TrendingUp", color: "#2563eb" },
  { id: "legal", name: "Legal", iconName: "Scale", color: "#0d9488" },
];

async function open(conversationTurns: number, agents = AGENTS) {
  const user = userEvent.setup();
  const onPick = vi.fn();
  render(<ChatRerunMenu agents={agents} conversationTurns={conversationTurns} onPick={onPick} />);
  await user.click(screen.getByRole("button", { name: "Rerun in" }));
  return { user, onPick };
}

describe("ChatRerunMenu", () => {
  it("reruns the prompt in the picked agent by default, with no scope switch for a single turn", async () => {
    const { user, onPick } = await open(1);
    expect(screen.queryByRole("radiogroup", { name: "Rerun scope" })).not.toBeInTheDocument();
    await user.click(await screen.findByRole("menuitem", { name: /Legal/ }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith("legal", "prompt");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("reruns the whole conversation once that scope is chosen", async () => {
    const { user, onPick } = await open(6);
    await user.click(await screen.findByRole("radio", { name: "Conversation" }));
    await user.click(screen.getByRole("menuitem", { name: /Finance/ }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith("finance", "conversation");
  });

  it("shows an inert empty state when no agents are ready", async () => {
    await open(1, []);
    expect(await screen.findByText("No ready agents")).toBeInTheDocument();
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
  });
});
