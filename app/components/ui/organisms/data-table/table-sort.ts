import type { ColumnDef, TableSort } from "./types";

export function nextSort<Row>(current: TableSort | null, col: ColumnDef<Row>): TableSort {
  if (current?.key === col.key) return { key: col.key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key: col.key, dir: col.firstDir ?? "asc" };
}

export function sortRows<Row>(rows: Row[], columns: ColumnDef<Row>[], sort: TableSort | null): Row[] {
  if (!sort) return rows;
  const col = columns.find((c) => c.key === sort.key);
  if (!col?.compare) return rows;
  const dir = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => dir * col.compare!(a, b));
}
