import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { UserMenu } from "./user-menu";

describe("UserMenu", () => {
  it("fires the chosen item's onSelect", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<UserMenu name="Ada" items={[{ icon: null, label: "Settings", onSelect }]} />);
    await user.click(screen.getByRole("button", { name: /Ada/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Settings" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(<UserMenu name="Ada" items={[{ icon: null, label: "Settings", onSelect: vi.fn() }]} />);
    const trigger = screen.getByRole("button", { name: /Ada/ });
    await user.click(trigger);
    expect(await screen.findByRole("menu")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
  });
});
