import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  TableRulesPanel,
  type TableRules,
} from "~/components/dataroom/table-rules";

const rules: TableRules = {
  table_name: "ds_doc_sheet4",
  can_edit: true,
  style_rules: [
    {
      font: "white",
      columns: ["20'"],
      meaning: "反白部分價錢暫不適用",
      use: "exclude",
    },
  ],
  note_rules: [],
  columns: [
    {
      name: "DESTINATION",
      type: "VARCHAR",
      meaning: "目的地港口",
      unit: null,
      fill: "group",
      group_date: null,
      has_fonts: false,
    },
    {
      name: "20'",
      type: "VARCHAR",
      meaning: "20呎貨櫃運費",
      unit: "USD",
      fill: null,
      group_date: null,
      has_fonts: true,
    },
  ],
  edited: [],
};

afterEach(() => vi.unstubAllGlobals());

describe("TableRulesPanel", () => {
  it("lists the rules in plain language and saves only what a writer changed", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      Response.json(
        init?.method === "PATCH"
          ? { ...rules, style_rules: [], edited: ["style_rules"] }
          : rules,
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { unmount } = render(
      <TableRulesPanel documentId="doc-1" number={4} canEdit={false} />,
    );
    expect(
      await screen.findByText(/White text in 20': 反白部分價錢暫不適用/),
    ).toBeInTheDocument();
    expect(
      screen.getByText("DESTINATION: empty cells take their group's value"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Edit rules")).toBeNull();
    unmount();

    render(<TableRulesPanel documentId="doc-1" number={4} canEdit />);
    fireEvent.click(await screen.findByText("Edit rules"));
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]!);
    fireEvent.click(screen.getByText("Save rules"));
    await waitFor(() => expect(screen.getByText("Edited")).toBeInTheDocument());
    const [, init] = fetchMock.mock.calls.at(-1)!;
    expect(JSON.parse(String(init?.body))).toEqual({
      rules: 4,
      changes: { style_rules: [] },
    });
  });
});
