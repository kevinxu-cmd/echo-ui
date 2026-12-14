// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  READ_ONLY_PERMISSIONS,
  type DataroomFile,
  type DataroomFolder,
} from "~/components/dataroom/dataroom-data";
import type { FolderSelectionState } from "~/lib/dataroom-selection";
import { DataroomPicker, type DataroomPickerProps } from "./chat-dataroom-picker";

const base = {
  description: "",
  owner: "",
  visibility: "",
  uploadedBy: "",
  createdAt: "",
  addedAt: "",
  updatedAt: "",
  permissions: READ_ONLY_PERMISSIONS,
  pinned: false,
};

const folder = (
  id: string,
  name: string,
  parentId: string | null,
  systemRole: DataroomFolder["systemRole"] = null,
): DataroomFolder => ({
  ...base,
  id,
  name,
  type: "folder",
  parentId,
  folderKind: systemRole ? "system" : "user",
  systemRole,
  documentCount: 0,
  folderCount: 0,
});

const file = (id: string, name: string, folderId: string): DataroomFile => ({
  ...base,
  id,
  name,
  type: "file",
  kind: "pdf",
  bytes: 1,
  folderId,
  folderIds: [folderId],
  hasStoredOriginal: false,
  hasPreviewPdf: false,
  content: "",
  pageCount: null,
});

const FOLDERS = [
  folder("root", "Acme", null, "org_root"),
  folder("policies", "Policies", "root"),
  folder("finance", "Finance", "root", "team_root"),
  folder("q3", "Q3 close", "finance"),
  folder("legal", "Legal", "root", "team_root"),
  folder("contracts", "Contracts", "legal"),
  folder("mine", "My files", "root", "user_personal_org"),
];

const FILES = [
  file("handbook", "Company handbook.pdf", "root"),
  file("bridge", "Revenue bridge.pdf", "q3"),
  file("board", "Board deck.pdf", "finance"),
  file("msa", "Contracts summary.pdf", "contracts"),
];

function setup(over: Partial<DataroomPickerProps> = {}) {
  const props: DataroomPickerProps = {
    folders: FOLDERS,
    files: FILES,
    rootId: "root",
    onSelectAll: vi.fn(),
    onDeselectAll: vi.fn(),
    isFileSelected: () => true,
    folderState: (): FolderSelectionState => "all",
    onToggleFile: vi.fn(),
    onToggleFolder: vi.fn(),
    ...over,
  };
  render(<DataroomPicker {...props} />);
  return props;
}

const row = (name: string) => screen.getByRole("checkbox", { name: new RegExp(`^${name}`) });

describe("DataroomPicker", () => {
  it("groups the root level the way the Dataroom page does", () => {
    setup();
    const org = screen.getByRole("group", { name: "Organization" });
    const teams = screen.getByRole("group", { name: "Teams" });
    const personal = screen.getByRole("group", { name: "Personal" });
    expect(within(org).getByRole("checkbox", { name: /Policies/ })).toBeInTheDocument();
    expect(within(org).getByRole("checkbox", { name: /Company handbook/ })).toBeInTheDocument();
    expect(within(teams).getByRole("checkbox", { name: /Finance/ })).toBeInTheDocument();
    expect(within(teams).getByRole("checkbox", { name: /Legal/ })).toBeInTheDocument();
    expect(within(personal).getByRole("checkbox", { name: /My files/ })).toBeInTheDocument();
  });

  it("never offers the org root as a row beside its own children", () => {
    setup();
    expect(screen.queryByRole("checkbox", { name: /^Acme/ })).not.toBeInTheDocument();
  });

  it("shows each folder's file count", () => {
    setup();
    expect(row("Finance")).toHaveTextContent("2");
    expect(row("Legal")).toHaveTextContent("1");
  });

  it("toggles a folder from anywhere on its row, without drilling in", async () => {
    const props = setup();
    await userEvent.click(screen.getByText("Finance"));
    expect(props.onToggleFolder).toHaveBeenCalledExactlyOnceWith("finance");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("reports a partly selected folder as mixed", () => {
    setup({ folderState: (id) => (id === "finance" ? "some" : "none") });
    expect(row("Finance")).toHaveAttribute("aria-checked", "mixed");
    expect(row("Legal")).toHaveAttribute("aria-checked", "false");
  });

  it("drills into a folder in place and climbs back out", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Open Finance" }));
    const nav = screen.getByRole("navigation", { name: "Folder location" });
    expect(within(nav).getByText("Finance")).toHaveAttribute("aria-current", "location");
    expect(row("Q3 close")).toBeInTheDocument();
    expect(row("Board deck")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Teams" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Open Q3 close" }));
    expect(row("Revenue bridge")).toBeInTheDocument();
    // An ancestor crumb jumps straight there.
    await userEvent.click(within(screen.getByRole("navigation")).getByRole("button", { name: "Finance" }));
    expect(row("Q3 close")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("group", { name: "Teams" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("says so when a folder is empty", async () => {
    setup({ files: FILES.filter((f) => f.id !== "board" && f.id !== "bridge") });
    await userEvent.click(screen.getByRole("button", { name: "Open Finance" }));
    await userEvent.click(screen.getByRole("button", { name: "Open Q3 close" }));
    expect(screen.getByText("Empty folder")).toBeInTheDocument();
  });

  it("deselects all as a shortcut, and rows stay tickable", async () => {
    const props = setup();
    await userEvent.click(screen.getByRole("button", { name: "Deselect all" }));
    expect(props.onDeselectAll).toHaveBeenCalledOnce();
    await userEvent.click(row("Company handbook.pdf"));
    expect(props.onToggleFile).toHaveBeenCalledWith("handbook");
  });

  it("selects all as a shortcut", async () => {
    const props = setup({ isFileSelected: () => false, folderState: () => "none" });
    await userEvent.click(screen.getByRole("button", { name: "Select all" }));
    expect(props.onSelectAll).toHaveBeenCalledOnce();
  });

  it("searches across every level and names where each hit lives", async () => {
    setup();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search dataroom…" }), "contracts");
    const folderHit = screen.getByRole("checkbox", { name: /^Contracts\s*Legal/ });
    const fileHit = screen.getByRole("checkbox", { name: /^Contracts summary/ });
    expect(folderHit).toHaveTextContent("Legal");
    expect(fileHit).toHaveTextContent("Legal / Contracts");
    expect(screen.queryByRole("group", { name: "Teams" })).not.toBeInTheDocument();
  });

  it("names the section of a top-level hit, which has no path", async () => {
    setup();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search dataroom…" }), "files");
    expect(screen.getByRole("checkbox", { name: /^My files/ })).toHaveTextContent("Personal");
  });

  it("drills from a search hit into the folder, clearing the search", async () => {
    setup();
    const search = screen.getByRole("searchbox", { name: "Search dataroom…" });
    await userEvent.type(search, "q3");
    await userEvent.click(screen.getByRole("button", { name: "Open Q3 close" }));
    expect(search).toHaveValue("");
    const nav = screen.getByRole("navigation", { name: "Folder location" });
    expect(within(nav).getByRole("button", { name: "Finance" })).toBeInTheDocument();
    expect(within(nav).getByText("Q3 close")).toHaveAttribute("aria-current", "location");
    expect(row("Revenue bridge")).toBeInTheDocument();
  });

  it("says so when nothing matches", async () => {
    setup();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search dataroom…" }), "zzz");
    expect(screen.getByText("No matches")).toBeInTheDocument();
  });

  describe("footer", () => {
    it("reads all files in context", () => {
      setup();
      expect(screen.getByText("All 4 files in context")).toBeInTheDocument();
    });

    it("reads a partial scope as a fraction", () => {
      setup({ isFileSelected: (id) => id === "bridge" });
      expect(screen.getByText("1 of 4 files in context")).toBeInTheDocument();
    });

    it("reads an empty scope", () => {
      setup({ isFileSelected: () => false });
      expect(screen.getByText("No files in context")).toBeInTheDocument();
    });
  });

  describe("keyboard", () => {
    it("focuses the search box on open and walks the rows with the arrows", async () => {
      setup();
      const search = screen.getByRole("searchbox", { name: "Search dataroom…" });
      expect(search).toHaveFocus();
      await userEvent.keyboard("{ArrowDown}");
      expect(row("Policies")).toHaveFocus();
      await userEvent.keyboard("{ArrowDown}");
      expect(row("Company handbook")).toHaveFocus();
      await userEvent.keyboard("{ArrowUp}{ArrowUp}");
      expect(search).toHaveFocus();
    });

    it("drills with ArrowRight and climbs back to the folder it left with ArrowLeft", async () => {
      setup();
      await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
      expect(row("Finance")).toHaveFocus();
      await userEvent.keyboard("{ArrowRight}");
      expect(row("Q3 close")).toHaveFocus();
      await userEvent.keyboard("{ArrowLeft}");
      expect(row("Finance")).toHaveFocus();
    });

    it("does nothing on ArrowRight over a file", async () => {
      setup();
      await userEvent.keyboard("{ArrowDown}{ArrowDown}");
      expect(row("Company handbook")).toHaveFocus();
      await userEvent.keyboard("{ArrowRight}");
      expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    });

    it("toggles the focused row with Space", async () => {
      const props = setup();
      await userEvent.keyboard("{ArrowDown}{ArrowDown}");
      await userEvent.keyboard(" ");
      expect(props.onToggleFile).toHaveBeenCalledExactlyOnceWith("handbook");
    });
  });
});
