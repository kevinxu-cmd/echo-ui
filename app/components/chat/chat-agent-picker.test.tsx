// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatAgentPicker } from "./chat-agent-picker";
import { SELECTOR_VIEW_STORAGE_KEY, type SelectorPersona } from "./agent-selector-logic";

const base = {
  systemPrompt: "You are a senior professional.",
  iconName: null,
  color: null,
  tags: [],
  updatedAt: Date.parse("2026-06-12T00:00:00Z"),
};

const PERSONAS: SelectorPersona[] = [
  { ...base, id: "marketing", name: "Marketing", usage: 1200, publishedByName: "Echo", ownedByUser: false, isDefault: true },
  { ...base, id: "legal", name: "Legal", usage: 0, publishedByName: "Echo", ownedByUser: false, isDefault: true },
  { ...base, id: "sales", name: "Sales", usage: 2100, publishedByName: "you", ownedByUser: true, isDefault: false },
];

type PickerProps = Parameters<typeof ChatAgentPicker>[0];

function renderPicker(overrides: Partial<PickerProps> = {}) {
  const props: PickerProps = {
    open: true,
    onOpenChange: vi.fn(),
    personas: PERSONAS,
    selectedAgentId: "",
    onSelect: vi.fn(),
    ...overrides,
  };
  const utils = render(<ChatAgentPicker {...props} />);
  return { ...utils, props };
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("ChatAgentPicker", () => {
  it.each([
    ["grid card", false, "Select agent Sales"],
    ["list row", true, /Sales/],
  ])("selecting a %s fires onSelect and closes", async (_name, listView, name) => {
    const user = userEvent.setup();
    const { props } = renderPicker();
    if (listView) await user.click(screen.getByRole("radio", { name: "List view" }));
    await user.click(screen.getByRole("button", { name }));
    expect(props.onSelect).toHaveBeenCalledExactlyOnceWith("sales");
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it("remembers the list view across openings", async () => {
    const user = userEvent.setup();
    const { unmount } = renderPicker();
    await user.click(screen.getByRole("radio", { name: "List view" }));
    expect(window.localStorage.getItem(SELECTOR_VIEW_STORAGE_KEY)).toBe("list");
    unmount();
    renderPicker();
    expect(screen.getByRole("radio", { name: "List view" })).toBeChecked();
  });

  it("filters by search with an empty state, and clears back to the full set", async () => {
    const user = userEvent.setup();
    renderPicker();
    await user.type(screen.getByRole("searchbox", { name: "Search agents" }), "zzz-no-match");
    expect(screen.getByText(/No agents match/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(screen.getAllByRole("button", { name: /Select agent/ })).toHaveLength(3);
  });

  it("filters to the user's own agents through the publisher select", async () => {
    const user = userEvent.setup();
    renderPicker();
    await user.click(screen.getByRole("combobox", { name: "Filter by publisher" }));
    await user.click(await screen.findByRole("option", { name: "My agents" }));
    expect(screen.getAllByRole("button", { name: /Select agent/ }).map((b) => b.getAttribute("aria-label"))).toEqual([
      "Select agent Sales",
    ]);
  });

  it("closes on Escape without selecting", async () => {
    const user = userEvent.setup();
    const { props } = renderPicker();
    await user.keyboard("{Escape}");
    expect(props.onOpenChange).toHaveBeenLastCalledWith(false);
    expect(props.onSelect).not.toHaveBeenCalled();
  });
});
