import { describe, expect, it } from "vitest";
import type { ColumnDef } from "./types";
import { nextSort, sortRows } from "./table-sort";

type R = { name: string; runs: number };
const name: ColumnDef<R> = { key: "name", label: "Name", width: "1fr", compare: (a, b) => a.name.localeCompare(b.name), cell: () => null };
const runs: ColumnDef<R> = { key: "runs", label: "Runs", width: "1fr", firstDir: "desc", compare: (a, b) => a.runs - b.runs, cell: () => null };
const rows: R[] = [{ name: "b", runs: 2 }, { name: "a", runs: 9 }, { name: "c", runs: 4 }];

describe("nextSort", () => {
  it("uses firstDir on a new column (text asc, numeric desc)", () => {
    expect(nextSort(null, name)).toEqual({ key: "name", dir: "asc" });
    expect(nextSort({ key: "name", dir: "asc" }, runs)).toEqual({ key: "runs", dir: "desc" });
  });
  it("flips direction on the active column", () => {
    expect(nextSort({ key: "runs", dir: "desc" }, runs)).toEqual({ key: "runs", dir: "asc" });
  });
});

describe("sortRows", () => {
  it("sorts by the active comparator and direction without mutating input", () => {
    const out = sortRows(rows, [name, runs], { key: "runs", dir: "desc" });
    expect(out.map((r) => r.runs)).toEqual([9, 4, 2]);
    expect(rows[0].name).toBe("b");
  });
  it("returns rows unchanged for null sort or unknown key", () => {
    expect(sortRows(rows, [name], null)).toEqual(rows);
    expect(sortRows(rows, [name], { key: "ghost", dir: "asc" })).toEqual(rows);
  });
});
