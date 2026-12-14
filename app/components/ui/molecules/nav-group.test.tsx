import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LineChart } from "lucide-react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { isNavGroupActive, NavGroup } from "./nav-group";

const ITEMS = [
  { to: "/audit-logs", label: "Overview", end: true },
  { to: "/audit-logs/chats", label: "Chat logs" },
  { to: "/audit-logs/workflows", label: "Run logs" },
];

function renderAt(path: string, collapsed = false) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <NavGroup to="/audit-logs" icon={<LineChart />} label="Audit logs" items={ITEMS} collapsed={collapsed} />
    </MemoryRouter>,
  );
}

describe("isNavGroupActive", () => {
  it.each([
    ["/audit-logs", true],
    ["/audit-logs/chats/abc", true],
    ["/audit-logs-archive", false],
    ["/workflow", false],
  ])("%s → %s", (path, expected) => {
    expect(isNavGroupActive(path, "/audit-logs")).toBe(expected);
  });
});

describe("NavGroup expanded", () => {
  it.each([
    ["/audit-logs/chats/chat-1", "Chat logs", "Overview"],
    ["/audit-logs", "Overview", "Run logs"],
  ])("at %s marks only %s current", (path, current, other) => {
    renderAt(path);
    expect(screen.getByRole("link", { name: current })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: other })).not.toHaveAttribute("aria-current");
  });

  it("toggles the sub-items on click, even when the route opened them", async () => {
    const user = userEvent.setup();
    renderAt("/audit-logs/chats");
    const parent = screen.getByRole("button", { name: "Audit logs" });
    expect(parent).toHaveAttribute("aria-expanded", "true");

    await user.click(parent);
    expect(parent).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Chat logs" })).toBeNull();

    await user.click(parent);
    expect(screen.getByRole("link", { name: "Chat logs" })).toBeInTheDocument();
  });

  it("does not let a sub-item arm the rail's reorder drag", () => {
    const onPointerDown = vi.fn();
    render(
      <MemoryRouter initialEntries={["/audit-logs/chats"]}>
        <div onPointerDown={onPointerDown}>
          <NavGroup to="/audit-logs" icon={<LineChart />} label="Audit logs" items={ITEMS} />
        </div>
      </MemoryRouter>,
    );
    fireEvent.pointerDown(screen.getByRole("link", { name: "Chat logs" }));
    expect(onPointerDown).not.toHaveBeenCalled();
    fireEvent.pointerDown(screen.getByRole("button", { name: "Audit logs" }));
    expect(onPointerDown).toHaveBeenCalledTimes(1);
  });
});

describe("NavGroup collapsed", () => {
  it("opens a flyout with the current sub-item on hover", async () => {
    const user = userEvent.setup();
    renderAt("/audit-logs/workflows", true);
    await user.hover(screen.getByRole("button", { name: "Audit logs" }));
    const flyout = await screen.findByRole("dialog", { name: "Audit logs" });
    expect(within(flyout).getByRole("link", { name: "Run logs" })).toHaveAttribute("aria-current", "page");
  });

  it("opens the flyout on keyboard focus and moves focus to its first link on ArrowDown", async () => {
    const user = userEvent.setup();
    renderAt("/dataroom", true);
    await user.tab();
    const flyout = await screen.findByRole("dialog", { name: "Audit logs" });
    await user.keyboard("{ArrowDown}");
    await waitFor(() => {
      expect(document.activeElement).toBe(within(flyout).getByRole("link", { name: "Overview" }));
    });
  });
});
