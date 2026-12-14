import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DataroomFile } from "./dataroom-data";
import { DataroomPreviewOverlay } from "./dataroom-preview-overlay";

function file(name: string, sourceFormat: string, content = "Shipping handbook"): DataroomFile {
  return {
    id: "doc-1",
    type: "file",
    name,
    kind: "pdf",
    bytes: 10,
    folderId: "legal",
    folderIds: ["legal"],
    sourceFormat,
    content,
    description: "",
    owner: "-",
    visibility: "Org-wide",
    uploadedBy: "-",
    createdAt: "",
    addedAt: "",
    updatedAt: "",
    hasStoredOriginal: true,
    hasPreviewPdf: false,
    pageCount: null,
    permissions: { canEdit: true, canDelete: true, canMove: true, canShare: true },
    pinned: false,
  };
}

const GRID = {
  number: 1,
  name: "名單",
  header_row: 1,
  encoding: null,
  columns: [{ name: "編號", type: "VARCHAR" }],
  row_count: 1,
  version: 1,
  skipped_reason: null,
};

function serve(available: boolean, canEdit: boolean, grids: (typeof GRID)[] = [GRID]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      String(url).startsWith("/api/document-pages/")
        ? Response.json({ available, can_edit: canEdit, content_version: 1, pages: [] })
        : String(url).includes("sheet=")
          ? Response.json({
              number: 1,
              version: 1,
              columns: GRID.columns,
              offset: 0,
              total: 1,
              row_ids: [1],
              rows: [["A-001"]],
            })
          : String(url).startsWith("/api/document-sheets/")
          ? Response.json({ can_edit: canEdit, content_version: 1, sheets: grids })
          : Response.json({ can_edit: canEdit, content_version: 1, reingest_pending: null, items: [] }),
    ),
  );
}

function show(previewed: DataroomFile) {
  render(
    <MemoryRouter>
      <DataroomPreviewOverlay
        file={previewed}
        documentId={previewed.id}
        onClose={() => {}}
        onSelectFile={() => {}}
        rootTabLabel="Dataroom"
        rootTabHref="/dataroom"
        navigationFiles={[previewed]}
      />
    </MemoryRouter>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("DataroomPreviewOverlay text actions", () => {
  it("opens extracted text whenever the document has pages, whatever its file name", async () => {
    serve(true, true);
    show(file("handbook.docx", "docx"));

    expect(await screen.findByRole("button", { name: "Extracted text" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Read again" })).not.toBeInTheDocument();
  });

  it("previews a spreadsheet as its grid, editable only by writers", async () => {
    serve(true, true);
    show(file("名單.xlsx", "xlsx"));

    expect(await screen.findByText("A-001")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /名單/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Extracted text" })).not.toBeInTheDocument();
  });

  it("lets a reader browse the grid without an edit toggle", async () => {
    serve(true, false);
    show(file("名單.xlsx", "xlsx"));

    expect(await screen.findByText("A-001")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("shows the page tables and a re-extract for a spreadsheet read before grids", async () => {
    serve(true, true, []);
    show(file("名單.xlsx", "xlsx", "## Sheet: 名單\n\n| 編號 |\n| --- |\n| B-002 |\n"));

    expect(await screen.findByRole("button", { name: "Read again" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "B-002" })).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("offers writers a re-extract for a stored file without pages, even with a .pdf name", async () => {
    serve(false, true);
    show(file("scan.pdf", "pdf"));

    expect(await screen.findByRole("button", { name: "Read again" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Extracted text" })).not.toBeInTheDocument();
  });

  it("offers no re-extract for a note that has no stored PDF or Word file", async () => {
    serve(false, true);
    show(file("notes.pdf", "markdown"));
    await screen.findByText("Shipping handbook");
    expect(screen.queryByRole("button", { name: "Read again" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Extracted text" })).not.toBeInTheDocument();
  });
});
