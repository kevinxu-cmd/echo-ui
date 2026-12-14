// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { TeamOption } from "~/lib/agents.server";
import { ChatShareMenu, type ChatShareMenuProps } from "./chat-share-menu";

const TEAMS: TeamOption[] = [
  { teamId: "team-1", name: "Team Alpha" },
  { teamId: "team-2", name: "Team Beta" },
];

async function openMenu(props: Partial<ChatShareMenuProps> = {}) {
  const user = userEvent.setup();
  const onApply = vi.fn();
  render(<ChatShareMenu visibility="personal" teamIds={[]} teams={TEAMS} onApply={onApply} {...props} />);
  await user.click(screen.getByRole("button", { name: "Share" }));
  return { user, onApply };
}

describe("ChatShareMenu", () => {
  it("is disabled before the first message", () => {
    render(<ChatShareMenu visibility="personal" teamIds={[]} teams={TEAMS} onApply={vi.fn()} disabled />);
    expect(screen.getByRole("button", { name: "Share" })).toBeDisabled();
  });

  it("gates Apply on Team until a team is picked, then applies team_level with it", async () => {
    const { user, onApply } = await openMenu();
    await user.click(await screen.findByRole("menuitemradio", { name: "Team" }));
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /No teams selected/ }));
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Team Alpha" }));
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledExactlyOnceWith("team_level", ["team-1"]);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it.each([
    ["Organization", "org_level", []],
    ["Personal", "personal", ["team-1"]],
  ])("switching a team chat to %s applies %s with teams %j", async (tier, visibility, teamIds) => {
    const { user, onApply } = await openMenu({ visibility: "team_level", teamIds: ["team-1"] });
    await user.click(await screen.findByRole("menuitemradio", { name: tier }));
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledExactlyOnceWith(visibility, teamIds);
  });

  it("lets Personal pick teams optionally", async () => {
    const { user, onApply } = await openMenu();
    await user.click(screen.getByRole("button", { name: /No teams selected/ }));
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Team Beta" }));
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledExactlyOnceWith("personal", ["team-2"]);
  });

  it("discards an abandoned draft: Escape applies nothing and reopening shows the saved tier", async () => {
    const { user, onApply } = await openMenu();
    await user.click(await screen.findByRole("menuitemradio", { name: "Organization" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Share" }));
    expect(await screen.findByRole("menuitemradio", { name: "Personal" })).toHaveAttribute("aria-checked", "true");
  });
});
