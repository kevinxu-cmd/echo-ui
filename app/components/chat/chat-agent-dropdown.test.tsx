// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChatAgentDropdown, type ChatAgentDropdownProps } from "./chat-agent-dropdown";
import type { AgentTriggerOption } from "./chat-agent-dropdown-core";

const TRIGGER_RECT = {
  top: 700,
  left: 150,
  right: 310,
  bottom: 732,
  width: 160,
  height: 32,
  x: 150,
  y: 700,
  toJSON: () => ({}),
} as DOMRect;

const OPTIONS: AgentTriggerOption[] = [
  { id: "legal", name: "Legal", iconName: "Scale", color: "#0d9488", blurb: "Contract review" },
  { id: "sales", name: "Sales", iconName: "TrendingUp", color: "#2563eb", blurb: "Pipeline help" },
  { id: "support", name: "Support", iconName: "LifeBuoy", color: "#db2777", blurb: "Tickets" },
];

function setup(over: Partial<ChatAgentDropdownProps> = {}) {
  const props = {
    state: { state: "selected", agent: OPTIONS[0] } as const,
    options: OPTIONS,
    selectedAgentId: "legal",
    onSelect: vi.fn(),
    onBrowseAll: vi.fn(),
    onOpenSettings: vi.fn(),
    ...over,
  };
  render(<ChatAgentDropdown {...props} />);
  return { props, trigger: screen.queryByRole("button", { name: "Change agent" }) };
}

describe("ChatAgentDropdown", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (HTMLElement.prototype as unknown as { scrollHeight?: number }).scrollHeight;
  });

  it("opens the panel on the trigger's top edge, not beside and below it", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(TRIGGER_RECT);
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, value: 240 });
    const { trigger } = setup();
    await userEvent.click(trigger!);
    const panel = screen.getByRole("listbox", { name: "Choose agent" }).parentElement!.parentElement!;
    expect(panel).toHaveStyle({ bottom: "68px", left: "150px", width: "320px", maxHeight: "360px" });
    expect(panel.style.top).toBe("");
  });

  it("filters on the search box and reports no match", async () => {
    const { trigger } = setup();
    await userEvent.click(trigger!);
    await userEvent.type(screen.getByLabelText("Search agents"), "sal");
    expect(screen.getByRole("option", { name: /Sales/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Support/ })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Search agents"), "zzz");
    expect(screen.getByText("No agents match")).toBeInTheDocument();
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const { trigger } = setup();
    await userEvent.click(trigger!);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByLabelText("Search agents")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("fires onSelect, closes and returns focus when an agent is picked", async () => {
    const { props, trigger } = setup();
    await userEvent.click(trigger!);
    await userEvent.click(screen.getByRole("option", { name: /Sales/ }));
    expect(props.onSelect).toHaveBeenCalledWith("sales");
    expect(screen.queryByLabelText("Search agents")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("hands off to the modal from the footer", async () => {
    const { props, trigger } = setup();
    await userEvent.click(trigger!);
    await userEvent.click(screen.getByRole("button", { name: "Browse all agents…" }));
    expect(props.onBrowseAll).toHaveBeenCalled();
    expect(screen.queryByLabelText("Search agents")).not.toBeInTheDocument();
  });

  it("opens settings instead of the switcher on a locked thread", async () => {
    const { props } = setup({ state: { state: "locked", agent: OPTIONS[0] } });
    await userEvent.click(screen.getByRole("button", { name: "Agent settings" }));
    expect(props.onOpenSettings).toHaveBeenCalled();
    expect(screen.queryByLabelText("Search agents")).not.toBeInTheDocument();
  });
});
