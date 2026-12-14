import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ariaSort, SortHeaderCell } from "./sort-header";

describe("ariaSort", () => {
  it.each([
    [{ key: "runs", dir: "asc" } as const, "ascending"],
    [{ key: "runs", dir: "desc" } as const, "descending"],
    [{ key: "name", dir: "asc" } as const, "none"],
    [null, "none"],
  ])("reads %o as %s for the runs column", (sort, expected) => {
    expect(ariaSort(sort, "runs")).toBe(expected);
  });
});

describe("SortHeaderCell", () => {
  it("fires onSort with its key when clicked", () => {
    const onSort = vi.fn();
    render(<SortHeaderCell label="Runs" sortKey="runs" sort={{ key: "name", dir: "asc" }} onSort={onSort} />);
    fireEvent.click(screen.getByRole("button"));
    expect(onSort).toHaveBeenCalledWith("runs");
  });

  it.each([
    [{ key: "name", dir: "asc" } as const, "Sort by Runs"],
    [{ key: "runs", dir: "desc" } as const, "Sort by Runs, descending"],
  ])("announces direction only on the active column (%o)", (sort, name) => {
    render(<SortHeaderCell label="Runs" sortKey="runs" sort={sort} onSort={() => {}} />);
    expect(screen.getByRole("button", { name })).toBeInTheDocument();
  });
});
