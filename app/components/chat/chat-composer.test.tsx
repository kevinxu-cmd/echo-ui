// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { flushSync } from "react-dom";
import { describe, expect, it, vi } from "vitest";

import type { MentionItem } from "./chat-mention-core";
import { ChatComposer, type ChatComposerProps } from "./chat-composer";

const AGENT = { id: "legal", name: "Legal", iconName: "Scale", color: "#0d9488" };

const ITEMS: MentionItem[] = [
  { kind: "file", id: "f1", name: "A.pdf", parentName: null },
  { kind: "file", id: "f2", name: "B.pdf", parentName: null },
];

function setup(over: Partial<ChatComposerProps> = {}) {
  const props: ChatComposerProps = {
    value: "hi",
    onChange: vi.fn(),
    onSubmit: vi.fn((e) => e.preventDefault()),
    textareaRef: () => {},
    placeholder: "Ask anything",
    disabled: false,
    sendDisabled: false,
    addMenu: <button type="button">Add</button>,
    agent: {
      state: { state: "selected", agent: AGENT },
      options: [AGENT],
      selectedAgentId: "legal",
      onSelect: vi.fn(),
      onBrowseAll: vi.fn(),
      onOpenSettings: vi.fn(),
    },
    attachments: { files: [], onRemove: vi.fn() },
    tab: {
      breadcrumb: { state: "whole", segments: [], suffix: { kind: "allFiles" } },
      rerankLevel: "standard",
      onRerankLevelChange: vi.fn(),
      onConnect: vi.fn(),
      onTurnOff: vi.fn(),
      picker: {
        folders: [],
        files: [],
        rootId: "root",
        onSelectAll: vi.fn(),
        onDeselectAll: vi.fn(),
        isFileSelected: () => false,
        folderState: () => "none",
        onToggleFile: vi.fn(),
        onToggleFolder: vi.fn(),
      },
    },
    mentions: { items: [], onAccept: vi.fn(), liveCount: 0, query: null },
    ...over,
  };
  render(<ChatComposer {...props} />);
  return { props, textarea: screen.getByPlaceholderText("Ask anything") };
}

describe("ChatComposer", () => {
  it.each([
    ["Enter", "{Enter}", 1],
    ["Shift+Enter", "{Shift>}{Enter}{/Shift}", 0],
  ])("%s submits %i time(s)", async (_name, keys, calls) => {
    const { props, textarea } = setup();
    await userEvent.click(textarea);
    await userEvent.keyboard(keys);
    expect(props.onSubmit).toHaveBeenCalledTimes(calls);
  });

  it("swaps Send for a Stop button while streaming", async () => {
    const onStop = vi.fn();
    setup({ isStreaming: true, onStop, sendDisabled: true });
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("does not submit when the stream ends during the Stop click", async () => {
    const { props } = setup();
    cleanup();
    const onStop = vi.fn(() => {
      flushSync(() => view.rerender(<ChatComposer {...props} />));
    });
    const view = render(<ChatComposer {...props} isStreaming onStop={onStop} />);
    await userEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it("offers the thinking toggle only for a model with a thinking mode", async () => {
    const onToggle = vi.fn();
    setup();
    expect(screen.queryByRole("button", { name: "Thinking" })).toBeNull();
    cleanup();

    setup({ thinking: { enabled: false, onToggle } });
    const toggle = screen.getByRole("button", { name: "Thinking" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("does not submit on the Enter that commits an IME composition", () => {
    const { props, textarea } = setup();
    fireEvent.compositionStart(textarea);
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(props.onSubmit).not.toHaveBeenCalled();
    fireEvent.compositionEnd(textarea);
    fireEvent.keyDown(textarea, { key: "Enter", isComposing: true });
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it("accepts the active mention on Enter instead of sending, moving with the arrow keys", async () => {
    const { props, textarea } = setup({
      value: "@",
      mentions: { items: ITEMS, onAccept: vi.fn(), liveCount: 0, query: "" },
    });
    expect(textarea).toHaveAttribute("aria-activedescendant", screen.getAllByRole("option")[0].id);
    await userEvent.click(textarea);
    await userEvent.keyboard("{ArrowDown}");
    expect(textarea).toHaveAttribute("aria-activedescendant", screen.getAllByRole("option")[1].id);
    await userEvent.keyboard("{Enter}");
    expect(props.mentions.onAccept).toHaveBeenCalledExactlyOnceWith(ITEMS[1]);
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it("still submits on Enter when the open popover has nothing to accept", async () => {
    const { props, textarea } = setup({
      value: "@zzz",
      mentions: { items: [], onAccept: vi.fn(), liveCount: 0, query: "zzz" },
    });
    await userEvent.click(textarea);
    await userEvent.keyboard("{Enter}");
    expect(props.onSubmit).toHaveBeenCalled();
    expect(props.mentions.onAccept).not.toHaveBeenCalled();
  });

  it("closes the mention popover on Escape without accepting", async () => {
    const { props, textarea } = setup({
      value: "@q",
      mentions: { items: ITEMS, onAccept: vi.fn(), liveCount: 0, query: "q" },
    });
    await userEvent.click(textarea);
    await userEvent.keyboard("{Escape}");
    expect(props.mentions.onAccept).not.toHaveBeenCalled();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });
});
