import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SheetView } from "~/components/dataroom/sheet-view";
import type {
  DocumentSheetImage,
  DocumentSheetList,
} from "~/lib/document-images";

const columns = [
  { name: "port", type: "VARCHAR" as const },
  { name: "price", type: "BIGINT" as const },
];

const list: DocumentSheetList = {
  can_edit: false,
  content_version: 1,
  sheets: [
    {
      number: 1,
      name: "澳洲線",
      block: 1,
      header_row: 3,
      encoding: null,
      columns,
      row_count: 2,
      version: 1,
      skipped_reason: null,
    },
  ],
};

const image: DocumentSheetImage = {
  number: 1,
  name: "澳洲線",
  available: true,
  skipped_reason: null,
  rows: 5,
  cols: 3,
  default_width: 64,
  default_height: 20,
  widths: { "1": 100 },
  heights: {},
  hidden_rows: [],
  hidden_cols: [],
  freeze: null,
  merges: [[1, 1, 1, 3]],
  styles: [{}, { color: "ffffff", fill: "ffcc99" }],
  start: 1,
  cells: [
    [1, 1, "東西澳成本表", 0],
    [3, 1, "port", 0],
    [3, 2, "price", 0],
    [4, 1, "SYDNEY", 0],
    [4, 2, "2450", 0],
    [5, 1, "PERTH", 0],
    [5, 2, "1200", 1],
  ],
  matches: [],
  tables: [
    {
      number: 1,
      name: "澳洲線",
      table_name: "ds_1_au",
      header: [3, 3],
      data: [4, 5],
      cols: [1, 2],
      columns,
      source_columns: { port: 1, price: 2 },
      row_map: [[1, 4, 2]],
    },
  ],
};

afterEach(() => vi.unstubAllGlobals());

describe("SheetView", () => {
  it("highlights a cited table cell at its place in the sheet", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(image)),
    );
    const { container } = render(
      <SheetView
        documentId="doc-1"
        list={list}
        initialSheet={1}
        highlightCells={[[2, "price"]]}
        onList={() => {}}
        onReload={() => {}}
      />,
    );
    const cited = await waitFor(() => {
      const found = container.querySelector<HTMLElement>("[data-cited]");
      expect(found).not.toBeNull();
      return found!;
    });
    expect(cited.style.left).toBe(`${48 + 100}px`);
    expect(cited.style.top).toBe(`${4 * 20}px`);
    expect(cited.style.width).toBe("64px");
    expect(
      container.querySelector('[data-cell="1:1"]')?.getAttribute("style"),
    ).toContain("width: 228px");
  });

  it("draws a cell's Excel borders on its edges", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          ...image,
          styles: [
            ...image.styles,
            { border_top: "thin", border_bottom: "double ff0000" },
          ],
          cells: [...image.cells, [2, 3, "", 2]],
        }),
      ),
    );
    const { container } = render(
      <SheetView
        documentId="doc-1"
        list={list}
        initialSheet={1}
        onList={() => {}}
        onReload={() => {}}
      />,
    );
    const border = await waitFor(() => {
      const found = container.querySelector<HTMLElement>(
        '[data-cell="2:3"] [data-border]',
      );
      expect(found).not.toBeNull();
      return found!;
    });
    expect(border.style.borderTop).toContain("1px solid");
    expect(border.style.borderBottom).toMatch(
      /3px double (#ff0000|rgb\(255, 0, 0\))/,
    );
    expect(border.style.borderLeft).toBe("");
    expect(
      container.querySelector('[data-cell="4:1"] [data-border]'),
    ).toBeNull();
  });

  it("opens the table editor from the sheet toolbar when the user can edit", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        Response.json(
          url.includes("sheet=1")
            ? {
                number: 1,
                version: 1,
                columns,
                offset: 0,
                total: 2,
                row_ids: [1, 2],
                rows: [
                  ["SYDNEY", 2450],
                  ["PERTH", 1200],
                ],
                styles: [],
                notes: [],
              }
            : image,
        ),
      ),
    );
    render(
      <SheetView
        documentId="doc-1"
        list={{ ...list, can_edit: true }}
        onList={() => {}}
        onReload={() => {}}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Edit table" }));
    const cell = await screen.findByLabelText("Row 1, port");
    expect(cell).toHaveValue("SYDNEY");
    expect(cell).not.toHaveAttribute("readonly");
  });
});
