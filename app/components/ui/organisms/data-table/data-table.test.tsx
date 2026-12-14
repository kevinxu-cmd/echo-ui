import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, createRoutesStub } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { ColumnDef } from "./types";
import { DataTable } from "./data-table";

type R = { id: string; name: string; runs: number };
const rows: R[] = [
  { id: "1", name: "Alpha", runs: 4 },
  { id: "2", name: "Beta", runs: 9 },
];
const columns: ColumnDef<R>[] = [
  { key: "name", label: "Name", width: "1fr", compare: (a, b) => a.name.localeCompare(b.name), cell: (r) => r.name },
  { key: "runs", label: "Runs", width: "80px", align: "end", firstDir: "desc", compare: (a, b) => a.runs - b.runs, cell: (r) => r.runs },
  { key: "tags", label: "Tags", width: "1fr", sortable: false, cell: () => "x" },
];

function setup(extra: Partial<Parameters<typeof DataTable<R>>[0]> = {}) {
  const onSortChange = vi.fn();
  const onSelectedChange = vi.fn();
  render(
    <MemoryRouter>
      <DataTable<R>
        rows={rows}
        rowKey={(r) => r.id}
        columns={columns}
        ariaLabel="Demo table"
        sort={{ key: "name", dir: "asc" }}
        onSortChange={onSortChange}
        activate={{ kind: "navigate", to: (r) => `/x/${r.id}`, ariaLabel: (r) => r.name }}
        selectable
        selected={new Set(["1"])}
        onSelectedChange={onSelectedChange}
        bulkActions={[{ label: "Delete", onAction: vi.fn() }]}
        {...extra}
      />
    </MemoryRouter>,
  );
  return { onSortChange, onSelectedChange };
}

describe("DataTable", () => {
  it("sorts with firstDir on click and flips the active column", () => {
    const { onSortChange } = setup();
    fireEvent.click(screen.getByRole("button", { name: /sort by runs/i }));
    expect(onSortChange).toHaveBeenCalledWith({ key: "runs", dir: "desc" });
    fireEvent.click(screen.getByRole("button", { name: /sort by name/i }));
    expect(onSortChange).toHaveBeenCalledWith({ key: "name", dir: "desc" });
  });

  it("select-all is mixed with a partial selection and selects every visible row", () => {
    const { onSelectedChange } = setup();
    const all = screen.getByRole("checkbox", { name: /select all/i });
    expect(all).toHaveAttribute("aria-checked", "mixed");
    fireEvent.click(all);
    expect(onSelectedChange).toHaveBeenCalledWith(new Set(["1", "2"]));
  });

  it("selects every row across row groups from the one select-all", () => {
    const { onSelectedChange } = setup({
      selected: new Set(),
      rowGroupHeader: (row: R, index: number) => (index === 0 ? <span>Group {row.name}</span> : null),
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all" }));
    expect([...onSelectedChange.mock.calls[0][0]].sort()).toEqual(["1", "2"]);
  });

  it("hands the selected keys to a bulk action", () => {
    const onAction = vi.fn();
    setup({ selected: new Set(["2"]), bulkActions: [{ label: "Delete", onAction }] });
    expect(screen.getByRole("toolbar", { name: /bulk actions/i })).toHaveTextContent("1 selected");
    fireEvent.click(screen.getByRole("button", { name: /delete/i }));
    expect([...onAction.mock.calls[0][0]]).toEqual(["2"]);
  });

  it("keeps bulk actions unreachable while nothing is selected", () => {
    setup({ selected: new Set() });
    expect(screen.queryByRole("button", { name: /delete/i })).toBeNull();
  });

  it("renders the empty state when there are no rows", () => {
    setup({ rows: [], empty: { title: "No sessions yet", body: "Start a chat." } });
    expect(screen.getByText("No sessions yet")).toBeInTheDocument();
  });
});

describe("DataTable table semantics", () => {
  const CONTROL_ROLES = ["link", "button", "checkbox"] as const;

  /** Every link, button and checkbox in the table, and those a row's cell (or header) holds. */
  function controls() {
    const table = screen.getByRole("table", { name: "Demo table" });
    const all = CONTROL_ROLES.flatMap((role) => within(table).queryAllByRole(role));
    const inCells = within(table)
      .getAllByRole("row")
      .flatMap((row) => [...within(row).queryAllByRole("cell"), ...within(row).queryAllByRole("columnheader")])
      .flatMap((cell) => CONTROL_ROLES.flatMap((role) => within(cell).queryAllByRole(role)));
    return { all, inCells: new Set(inCells) };
  }

  it("puts every row control, the select-all and the row link inside a cell of a row", () => {
    setup({ footer: <button type="button">Load more</button> });
    const { all, inCells } = controls();

    expect(all.length).toBeGreaterThan(0);
    expect(all.filter((control) => !inCells.has(control))).toEqual([]);
    expect(inCells.has(screen.getByRole("link", { name: "Alpha" }))).toBe(true);
    expect(inCells.has(screen.getByRole("button", { name: "Load more" }))).toBe(true);
  });

  it("keeps a select-kind row button and a table with no checkbox column in cells too", () => {
    setup({ selectable: false, activate: { kind: "select", onSelect: vi.fn(), ariaLabel: (r: R) => r.name } });
    const { all, inCells } = controls();

    expect(all.filter((control) => !inCells.has(control))).toEqual([]);
    expect(inCells.has(screen.getByRole("button", { name: "Alpha" }))).toBe(true);
  });

  it("says which rows are selected through their checkbox, not aria-selected", () => {
    setup();

    expect(screen.getByRole("checkbox", { name: "Select Alpha" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Select Beta" })).not.toBeChecked();
    for (const row of screen.getAllByRole("row")) expect(row).not.toHaveAttribute("aria-selected");
  });

  /** The column header holding the sort button for `label`. */
  function sortableHeader(label: string) {
    const [header] = screen
      .getAllByRole("columnheader")
      .filter((h) => within(h).queryByRole("button", { name: `Sort by ${label}` }));
    return header;
  }

  const disclosure = () => <button type="button">Show drafts</button>;
  const rowMenu = () => <button type="button">Row menu</button>;
  it.each<[string, Partial<Parameters<typeof DataTable<R>>[0]>, string]>([
    ["a disclosure and an actions track", { selectable: false, leading: disclosure, trailing: rowMenu }, "Expand"],
    ["a disclosure, a checkbox and an actions track", { leading: disclosure, trailing: rowMenu }, "Select all"],
    ["only an actions track", { selectable: false, trailing: rowMenu }, "Name"],
  ])("gives every cell a column header, with %s", (_shape, extra, firstHeader) => {
    setup(extra);
    const table = screen.getByRole("table", { name: "Demo table" });
    const [header, ...body] = within(table).getAllByRole("row");
    const headers = within(header).getAllByRole("columnheader");
    for (const row of body) expect(within(row).getAllByRole("cell")).toHaveLength(headers.length);
    expect(headers[0]).toHaveAccessibleName(new RegExp(firstHeader));
    expect(headers[headers.length - 1]).toHaveAccessibleName("Actions");
  });

  it("gives every sortable header an aria-sort and leaves the unsortable one without", () => {
    setup();

    expect(sortableHeader("Name")).toHaveAttribute("aria-sort", "ascending");
    expect(sortableHeader("Runs")).toHaveAttribute("aria-sort", "none");
    expect(screen.getByRole("columnheader", { name: "Tags" })).not.toHaveAttribute("aria-sort");
  });

  it("follows the sort to the column that now holds it", () => {
    setup({ sort: { key: "runs", dir: "desc" } });

    expect(sortableHeader("Runs")).toHaveAttribute("aria-sort", "descending");
    expect(sortableHeader("Name")).toHaveAttribute("aria-sort", "none");
  });

  it("puts the empty state in a cell of its own row", () => {
    setup({ rows: [], empty: { title: "No sessions yet", body: "Start a chat." } });
    const [, emptyRow] = screen.getAllByRole("row");

    expect(within(within(emptyRow).getByRole("cell")).getByText("No sessions yet")).toBeInTheDocument();
  });
});

describe("DataTable navigate + preview", () => {
  function previewTable(onSelect?: (row: R) => void) {
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: () => (
          <DataTable<R>
            rows={rows}
            rowKey={(r) => r.id}
            columns={columns}
            ariaLabel="Demo table"
            sort={null}
            onSortChange={vi.fn()}
            activate={{ kind: "navigate", to: (r) => `/x/${r.id}`, ariaLabel: (r) => r.name, onSelect }}
          />
        ),
      },
      { path: "/x/:id", Component: () => <p>detail page</p> },
    ]);
    return render(<Stub initialEntries={["/"]} />);
  }

  it("previews on a plain left click instead of navigating", async () => {
    const onSelect = vi.fn();
    previewTable(onSelect);

    await userEvent.click(screen.getByRole("link", { name: "Alpha" }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].id).toBe("1");
    expect(screen.queryByText("detail page")).not.toBeInTheDocument();
  });

  it("opens the detail page on a double click", async () => {
    const onSelect = vi.fn();
    previewTable(onSelect);

    await userEvent.dblClick(screen.getByRole("link", { name: "Alpha" }));

    expect(await screen.findByText("detail page")).toBeInTheDocument();
  });

  it("leaves a modified click to the link, so open-in-new-tab still works", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    previewTable(onSelect);
    // The browser opens the new tab, so the click must reach it unprevented.
    // jsdom cannot open one (it logs "Not implemented: navigation"), so the
    // test records what the browser would see and takes the default itself.
    let prevented: boolean | undefined;
    const takeDefault = (event: MouseEvent) => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    };
    window.addEventListener("click", takeDefault);

    try {
      await user.keyboard("{Meta>}");
      await user.click(screen.getByRole("link", { name: "Alpha" }));
      await user.keyboard("{/Meta}");
    } finally {
      window.removeEventListener("click", takeDefault);
    }

    expect(onSelect).not.toHaveBeenCalled();
    expect(prevented).toBe(false);
  });

  it("leaves a keyboard activation to the link", async () => {
    const onSelect = vi.fn();
    previewTable(onSelect);

    fireEvent.click(screen.getByRole("link", { name: "Alpha" }), { detail: 0 });

    expect(onSelect).not.toHaveBeenCalled();
    expect(await screen.findByText("detail page")).toBeInTheDocument();
  });

  it("navigates on a plain click when no preview handler is given", async () => {
    previewTable(undefined);

    await userEvent.click(screen.getByRole("link", { name: "Alpha" }));

    expect(await screen.findByText("detail page")).toBeInTheDocument();
  });
});
