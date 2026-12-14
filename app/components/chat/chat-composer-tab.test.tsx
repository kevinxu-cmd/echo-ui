// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { ChatComposerTab, type ChatComposerTabProps } from "./chat-composer-tab";
import type { DataroomBreadcrumb } from "./chat-dataroom-breadcrumb-core";

const WHOLE: DataroomBreadcrumb = { state: "whole", segments: [], suffix: { kind: "allFiles" } };
const SCOPED: DataroomBreadcrumb = { state: "scoped", segments: ["Finance"], suffix: { kind: "fileCount", count: 3 } };
const OFF: DataroomBreadcrumb = { state: "off", segments: [], suffix: null };
const EMPTY: DataroomBreadcrumb = { state: "empty", segments: [], suffix: null };

function setup(breadcrumb: DataroomBreadcrumb, over: Partial<ChatComposerTabProps> = {}) {
  const props: ChatComposerTabProps = {
    breadcrumb,
    mentionCount: 0,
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
    ...over,
  };
  render(
    <MemoryRouter>
      <ChatComposerTab {...props} />
    </MemoryRouter>,
  );
  return props;
}

describe("ChatComposerTab", () => {
  // The breadcrumb goes last: the title's placeholders consume the row in
  // order, so an object in second place printed itself where `reranking=` was.
  it.each([
    ["whole", true, true, true, WHOLE],
    ["scoped", true, true, true, SCOPED],
    ["off", false, true, false, OFF],
    ["empty", false, false, false, EMPTY],
  ])("%s state: reranking=%s, picker=%s, turn-off=%s", (_name, rerank, picker, turnOff, breadcrumb) => {
    setup(breadcrumb);
    expect(!!screen.queryByRole("button", { name: /Search depth/ })).toBe(rerank);
    expect(!!screen.queryByRole("button", { name: /Edit Dataroom scope/ })).toBe(picker);
    expect(!!screen.queryByRole("button", { name: "Turn off Dataroom" })).toBe(turnOff);
  });

  it.each([
    [{ ...WHOLE, suffix: { kind: "allFilesHidden", hidden: 1 } } as DataroomBreadcrumb, 0, "1 hidden"],
    [{ ...SCOPED, suffix: { kind: "fileCount", count: 1 } } as DataroomBreadcrumb, 0, "1 file"],
    [WHOLE, 1, "+1 mentioned"],
  ])("renders singular counts from real plural keys (%#)", (breadcrumb, mentionCount, text) => {
    setup(breadcrumb, { mentionCount });
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("off state connects from the label and opens the picker from the chevron", async () => {
    const props = setup(OFF);
    await userEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(props.onConnect).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: "Edit Dataroom scope" }));
    expect(props.onConnect).toHaveBeenCalledOnce();
    expect(screen.getByPlaceholderText("Search dataroom…")).toBeInTheDocument();
  });

  it("hands the picked reranking level back to the caller", async () => {
    const props = setup(WHOLE);
    await userEvent.click(screen.getByRole("button", { name: /Search depth/ }));
    // The current level is the checked radio row, so picking it again is not a change.
    expect(screen.getByRole("menuitemradio", { name: "Balanced" })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Deep" }));
    expect(props.onRerankLevelChange).toHaveBeenCalledExactlyOnceWith("advanced");
  });

  it("does not report the level that is already set", async () => {
    const props = setup(WHOLE);
    await userEvent.click(screen.getByRole("button", { name: /Search depth/ }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Balanced" }));
    expect(props.onRerankLevelChange).not.toHaveBeenCalled();
  });

  it.each([
    ["whole", WHOLE],
    ["scoped", SCOPED],
  ])("turns the dataroom straight off from the %s state, bypassing the picker", async (_name, breadcrumb) => {
    const props = setup(breadcrumb);
    await userEvent.click(screen.getByRole("button", { name: "Turn off Dataroom" }));
    expect(props.onTurnOff).toHaveBeenCalledOnce();
    expect(props.picker.onDeselectAll).not.toHaveBeenCalled();
    expect(screen.queryByPlaceholderText("Search dataroom…")).not.toBeInTheDocument();
  });

  /**
   * The reported bug: Escape left the focus ring on a label-only trigger with
   * the folder icon outside it. The trigger now spans the whole control and
   * the turn-off button sits over its leading icon, so Tab must still meet the
   * icon first, as the eye does.
   */
  it("reaches the turn-off control before the picker trigger by keyboard", async () => {
    setup(WHOLE);
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Turn off Dataroom" })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: /Edit Dataroom scope/ })).toHaveFocus();
  });

  it("returns focus to the trigger when Escape closes the picker", async () => {
    setup(WHOLE);
    const trigger = screen.getByRole("button", { name: /Edit Dataroom scope/ });
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("dialog", { name: "Edit Dataroom scope" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("opens the picker without turning the dataroom off", async () => {
    const props = setup(WHOLE);
    await userEvent.click(screen.getByRole("button", { name: /Edit Dataroom scope/ }));
    expect(props.onTurnOff).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText("Search dataroom…")).toBeInTheDocument();
  });
});
