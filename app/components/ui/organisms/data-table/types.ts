import type { ReactNode } from "react";

export type SortDir = "asc" | "desc";
export type TableSort = { key: string; dir: SortDir };

export type ColumnDef<Row> = {
  key: string;
  label: string;
  /** CSS grid track, such as "minmax(220px,2fr)" or "72px". */
  width: string;
  align?: "start" | "end";
  /** Default true. Non-sortable headers render a plain span. */
  sortable?: boolean;
  /** First-click direction. Default "asc"; pass "desc" for numeric and date columns. */
  firstDir?: SortDir;
  /** Required when sortable. Ascending comparator. */
  compare?: (a: Row, b: Row) => number;
  cell: (row: Row) => ReactNode;
};

export type RowActivation<Row> =
  | {
      kind: "navigate";
      to: (row: Row) => string;
      ariaLabel: (row: Row) => string;
      /**
       * For a surface that has both a preview panel and a detail page: a plain
       * left click previews the row instead of navigating, while a double
       * click, a modified click (new tab/window) and a keyboard activation
       * still follow the link. Omit on a table whose rows only navigate.
       */
       onSelect?: (row: Row) => void;
    }
  | { kind: "select"; onSelect: (row: Row) => void; ariaLabel: (row: Row) => string };

export type BulkAction = {
  label: string;
  icon?: ReactNode;
  destructive?: boolean;
  onAction: (keys: string[]) => void;
};

export type EmptyStateContent = { icon?: ReactNode; title: string; body: string; cta?: ReactNode };

export type DataTableProps<Row> = {
  rows: Row[];
  /** Returns a stable, unique key for a row, used for selection and as the row's `id`. */
  rowKey: (row: Row) => string;
  /** The columns, in order: each with a `key`, a `label`, a grid track `width`, and a `cell` renderer. */
  columns: ColumnDef<Row>[];
  /** Names the table for assistive technology. */
  ariaLabel: string;
  /** `card` puts the table on a rounded, bordered card that scrolls sideways when the columns are wider than it. */
  container?: "page" | "card";
  /** `comfortable` makes 64px rows, for libraries; `default` rows are 52px. */
  density?: "default" | "comfortable";
  /** The current sort, or null for the rows' own order. */
  sort: TableSort | null;
  /** Called with the next sort when a heading is clicked. */
  onSortChange: (sort: TableSort) => void;
  /** What a click on a row does: `navigate` follows a link, and `select` calls a handler. */
  activate: RowActivation<Row>;
  /** The row open in a side panel. It gets `aria-current` and the active background. */
  activeRowKey?: string | null;
  /**
   * Row highlighted from outside the table (Logs: the chart column the
   * pointer is over). Paints the same hover surface a pointer would.
   */
  hoveredRowKey?: string | null;
  /** Reports the row the pointer is over, for hover shared with another view. */
  onRowHover?: (row: Row | null) => void;
  /** Every table renders the leading checkbox column by default. Opt out only for a surface with no row actions at all. */
  selectable?: boolean;
  /** The keys of the selected rows. */
  selected?: ReadonlySet<string>;
  /** Called with the next set of selected keys. */
  onSelectedChange?: (next: Set<string>) => void;
  /** Actions for the floating bar shown while rows are selected. Each receives the selected keys. */
  bulkActions?: BulkAction[];
  /** A control before the checkbox, such as a disclosure that shows a row's drafts. */
  leading?: (row: Row) => ReactNode;
  /** A control at the end of the row, such as an actions menu, in a 36px column. */
  trailing?: (row: Row) => ReactNode;
  /** Expanded detail below a row, outside its hover surface. */
  rowFooter?: (row: Row) => ReactNode;
  /**
   * Band rendered above a row that opens a new group, and nothing for a row
   * that continues one - the caller decides where a group starts (Audit
   * trail's workflow index: "Needs attention", then "Healthy"). One column
   * header and one select-all still cover every group.
   */
  rowGroupHeader?: (row: Row, index: number) => ReactNode;
  /** A minimum-width class, such as "min-w-[70rem]", applied to the header and every row so a wide table scrolls as one. */
  rowMinWidthClass?: string;
  /** Rendered above the table. */
  toolbar?: ReactNode;
  /** Rendered in a bar below the rows that stays at the bottom as they scroll. */
  footer?: ReactNode;
  /** Shown in place of the rows when there are none: a title, a body, and optionally an icon and a call to action. */
  empty?: EmptyStateContent;
};
