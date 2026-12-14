import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { type ColSort, SortHeaderCell } from "./sort-header";

const meta = {
  title: "Molecules/SortHeaderCell",
  component: SortHeaderCell,
  argTypes: {
    sort: { control: false },
    onSort: { control: false },
  },
} satisfies Meta<typeof SortHeaderCell>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A column that is not sorted: a muted double chevron. */
export const Idle: Story = {
  args: {
    label: "Runs",
    sortKey: "runs",
    sort: { key: "name", dir: "asc" },
    onSort: () => {},
  },
};

/** The sorted column, ascending. */
export const ActiveAscending: Story = {
  args: {
    label: "Agent",
    sortKey: "name",
    sort: { key: "name", dir: "asc" },
    onSort: () => {},
  },
};

/** Sorted descending, with `align="end"` for a numeric column. */
export const ActiveDescending: Story = {
  args: {
    label: "Runs",
    sortKey: "runs",
    align: "end",
    sort: { key: "runs", dir: "desc" },
    onSort: () => {},
  },
};

/** A working header row: click a heading to sort by it, and click it again to flip the direction. */
export const HeaderRow: Story = {
  args: {
    label: "Agent",
    sortKey: "name",
    sort: { key: "name", dir: "asc" },
    onSort: () => {},
  },
  render: function HeaderRowStory() {
    const [sort, setSort] = useState<ColSort>({ key: "name", dir: "asc" });
    const onSort = (key: string) =>
      setSort((prev) =>
        prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" },
      );
    return (
      <div className="w-[480px] border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4">
        <div className="grid grid-cols-[1.4fr_1fr_0.6fr] items-center gap-x-3 py-2 text-[11px] font-semibold tracking-wide">
          <SortHeaderCell label="Agent" sortKey="name" sort={sort} onSort={onSort} />
          <SortHeaderCell label="Published by" sortKey="publishedBy" sort={sort} onSort={onSort} />
          <SortHeaderCell label="Runs" sortKey="runs" align="end" sort={sort} onSort={onSort} />
        </div>
      </div>
    );
  },
};
