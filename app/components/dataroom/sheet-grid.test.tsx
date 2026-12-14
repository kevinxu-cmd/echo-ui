import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  SheetGrid,
  markdownTables,
  parseSheetValue,
  useSheetList,
} from "~/components/dataroom/sheet-grid";
import type { DocumentSheetList, DocumentSheetRows } from "~/lib/document-images";

function sheets(canEdit: boolean, version = 4): DocumentSheetList {
  return {
    can_edit: canEdit,
    content_version: version,
    sheets: [
      {
        number: 1,
        name: "名單",
        block: 1,
        header_row: 5,
        encoding: null,
        columns: [
          { name: "編號", type: "VARCHAR", filled_down: true },
          { name: "薪資", type: "BIGINT" },
        ],
        row_count: 2,
        version: 1,
        skipped_reason: null,
      },
      {
        number: 2,
        name: "備註",
        block: 1,
        header_row: null,
        encoding: null,
        columns: [],
        row_count: 0,
        version: 1,
        skipped_reason: "empty",
      },
    ],
  };
}

function rows(salary: number): DocumentSheetRows {
  return {
    number: 1,
    version: 1,
    columns: sheets(true).sheets[0]!.columns,
    offset: 0,
    total: 2,
    row_ids: [1, 2],
    rows: [
      ["001", salary],
      ["002", 50001],
    ],
  };
}

function server(canEdit: boolean, patch: () => Response, salary = { value: 50000 }) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") return patch();
    return String(url).includes("sheet=")
      ? Response.json(rows(salary.value))
      : Response.json(sheets(canEdit));
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("parseSheetValue", () => {
  it("accepts only values of the column type", () => {
    expect(parseSheetValue("BIGINT", "12")).toEqual({ value: 12, valid: true });
    expect(parseSheetValue("BIGINT", "1.5").valid).toBe(false);
    expect(parseSheetValue("DOUBLE", "1.5")).toEqual({ value: 1.5, valid: true });
    expect(parseSheetValue("DATE", "2026-02-01")).toEqual({ value: "2026-02-01", valid: true });
    expect(parseSheetValue("DATE", "02/01/2026").valid).toBe(false);
    expect(parseSheetValue("VARCHAR", "007")).toEqual({ value: "007", valid: true });
    expect(parseSheetValue("BIGINT", "")).toEqual({ value: null, valid: true });
  });

  it("keeps integers beyond JavaScript precision as digit strings", () => {
    expect(parseSheetValue("BIGINT", "9007199254740993")).toEqual({
      value: "9007199254740993",
      valid: true,
    });
    expect(parseSheetValue("BIGINT", "9223372036854775808").valid).toBe(false);
  });

  it("reads the pipe tables of a sheet's page text", () => {
    expect(markdownTables("## Sheet: 名單\n\n| 編號 | 備註 |\n| --- | --- |\n| 001 | a \\| b |\n")).toEqual([
      { name: "名單", header: ["編號", "備註"], rows: [["001", "a | b"]] },
    ]);
  });
});

function Grid() {
  const { list, setList, reload } = useSheetList("doc-1");
  return list && list !== "error" ? (
    <SheetGrid documentId="doc-1" list={list} onList={setList} onReload={reload} />
  ) : null;
}

async function editing() {
  fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
}

describe("SheetGrid", () => {
  it("has a tab per sheet and says why a skipped sheet has no grid", async () => {
    vi.stubGlobal("fetch", server(false, () => Response.json(sheets(false))));
    render(<Grid />);

    expect(await screen.findByRole("tab", { name: /名單/ })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: /備註/ }));
    expect(screen.getByText("This sheet wasn't read: empty.")).toBeInTheDocument();
  });

  it("shows typed, formatted values read-only with column hints", async () => {
    vi.stubGlobal("fetch", server(false, () => Response.json(sheets(false))));
    render(<Grid />);

    expect(await screen.findByText("50,000")).toBeInTheDocument();
    expect(screen.getByText("001")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /薪資/ })).toHaveAttribute("title", "bigint");
    expect(screen.getByText("copied from above")).toBeInTheDocument();
    expect(screen.getByText("Column names from row 5")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Row 1/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("tints the cited cells", async () => {
    vi.stubGlobal("fetch", server(false, () => Response.json(sheets(false))));
    const list = sheets(false);
    render(
      <SheetGrid documentId="doc-1" list={list} initialSheet={1} highlightCells={[[2, "薪資"]]} onList={() => {}} onReload={() => {}} />,
    );

    expect((await screen.findByText("50,001")).closest("td")).toHaveClass("bg-[var(--accent-yellow-tint)]");
    expect(screen.getByText("002").closest("td")).not.toHaveClass("bg-[var(--accent-yellow-tint)]");
  });

  it("filters and sorts on the server", async () => {
    const fetch = server(false, () => Response.json(sheets(false)));
    vi.stubGlobal("fetch", fetch);
    render(<Grid />);
    await screen.findByText("50,000");

    fireEvent.change(screen.getByRole("searchbox", { name: "Filter rows" }), {
      target: { value: "王" },
    });
    await waitFor(() =>
      expect(fetch.mock.calls.some(([url]) => String(url).includes("q=%E7%8E%8B"))).toBe(true),
    );
    const salary = screen.getByRole("button", { name: /薪資/ });
    fireEvent.click(salary);
    await waitFor(() =>
      expect(fetch.mock.calls.some(([url]) => String(url).includes("sort=%E8%96%AA%E8%B3%87"))).toBe(
        true,
      ),
    );
    fireEvent.click(salary);
    await waitFor(() =>
      expect(fetch.mock.calls.some(([url]) => String(url).includes("desc=true"))).toBe(true),
    );
  });

  it("blocks saving a value that doesn't fit its column", async () => {
    vi.stubGlobal("fetch", server(true, () => Response.json(sheets(true, 5))));
    render(<Grid />);
    await editing();

    const salary = await screen.findByLabelText("Row 1, 薪資");
    expect(salary).toHaveValue("50000");
    expect(screen.getByLabelText("Row 1, 編號")).toHaveValue("001");

    fireEvent.change(salary, { target: { value: "lots" } });
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(salary, { target: { value: "61000" } });
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("saves an edit and shows the new values", async () => {
    const salary = { value: 50000 };
    vi.stubGlobal(
      "fetch",
      server(
        true,
        () => {
          salary.value = 61000;
          return Response.json(sheets(true, 5));
        },
        salary,
      ),
    );
    render(<Grid />);
    await editing();
    fireEvent.change(await screen.findByLabelText("Row 1, 薪資"), { target: { value: "61000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.getByLabelText("Row 1, 薪資")).toHaveValue("61000"));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("a stale save says so and offers a reload that drops the edit", async () => {
    vi.stubGlobal(
      "fetch",
      server(true, () =>
        Response.json({ code: "content_version_conflict", detail: "x" }, { status: 409 }),
      ),
    );
    render(<Grid />);
    await editing();
    fireEvent.change(await screen.findByLabelText("Row 1, 薪資"), { target: { value: "61000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This document changed after you opened it.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(screen.getByLabelText("Row 1, 薪資")).toHaveValue("50000"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("sends edits and deletions by row id", async () => {
    const patches: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "PATCH") {
          patches.push(JSON.parse(String(init.body)));
          return Response.json(sheets(true, 5));
        }
        if (!String(url).includes("sheet=")) return Response.json(sheets(true));
        return Response.json({
          ...rows(50000),
          row_ids: [7, 9],
          rows: [
            ["001", "9007199254740993"],
            ["002", 50001],
          ],
        });
      }),
    );
    render(<Grid />);
    await editing();
    expect(await screen.findByLabelText("Row 1, 薪資")).toHaveValue("9007199254740993");
    fireEvent.change(screen.getByLabelText("Row 2, 薪資"), { target: { value: "9007199254740995" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]).toMatchObject({
      edits: [{ row: 9, column: "薪資", value: "9007199254740995" }],
    });
  });

  it("refuses to edit a page whose rows came without ids", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        String(url).includes("sheet=")
          ? Response.json({ ...rows(50000), row_ids: [1] })
          : Response.json(sheets(true)),
      ),
    );
    render(<Grid />);
    await editing();

    expect(await screen.findByLabelText("Row 1, 薪資")).toHaveAttribute("readonly");
    expect(screen.getByRole("alert")).toHaveTextContent("This page can't be edited right now.");
  });

  it("keeps arrow keys in its cells and Escape while edits are unsaved", async () => {
    vi.stubGlobal("fetch", server(true, () => Response.json(sheets(true))));
    const behind = vi.fn();
    window.addEventListener("keydown", behind);
    render(<Grid />);
    await editing();
    const salary = await screen.findByLabelText("Row 1, 薪資");

    fireEvent.keyDown(salary, { key: "ArrowRight" });
    fireEvent.change(salary, { target: { value: "50500" } });
    fireEvent.keyDown(salary, { key: "Escape" });
    expect(behind).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    fireEvent.keyDown(salary, { key: "Escape" });

    expect(behind).toHaveBeenCalledTimes(1);
    window.removeEventListener("keydown", behind);
  });
});
