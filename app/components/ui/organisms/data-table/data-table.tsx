import { Fragment, useMemo, type ReactNode } from "react";
import { ChevronDown, ChevronsUpDown, ChevronUp } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";

import { Checkbox } from "~/components/ui/atoms/checkbox";
import { EmptyState } from "~/components/ui/molecules/empty-state";
import { ariaSort } from "~/components/ui/molecules/sort-header";
import { isPlainRowClick, TABLE_ROW_FOCUS_CLASS, TableRow } from "~/components/ui/molecules/table-row";
import { SCROLL_FADE_INSET_ATTR } from "~/lib/use-scroll-fade";
import { cn } from "~/utils/cn";
import { BulkBar } from "./bulk-bar";
import { selectionState, toggleAll, toggleKey } from "./table-selection";
import { nextSort, sortRows } from "./table-sort";
import type { ColumnDef, DataTableProps, SortDir } from "./types";

const EMPTY_SELECTION: ReadonlySet<string> = new Set();

/**
 * Sort direction glyph for a `DataTable` column header. A local copy of
 * `SortGlyph` (~/components/ui/molecules/sort-header): that component
 * hardcodes the active glyph to `--text-primary`, but the table's active
 * sort column reads blue, so the active branch is recolored here rather than
 * reused as-is.
 *
 * The idle glyph is hover-revealed: invisible until the header is hovered or
 * its sort button is keyboard-focused, then 60% opacity.
 */
function TableSortGlyph({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) {
    return (
      <ChevronsUpDown
        className="size-3 shrink-0 opacity-0 transition-opacity duration-fast ease-out group-hover/sort:opacity-60 group-focus-visible/sort:opacity-60"
        strokeWidth={2}
        aria-hidden
      />
    );
  }
  const Glyph = dir === "asc" ? ChevronUp : ChevronDown;
  return <Glyph className="size-3 shrink-0 text-[var(--accent-blue)]" strokeWidth={2.5} aria-hidden />;
}

/**
 * Leading (disclosure) and selection tracks. On their own each is a track of
 * its own; together they share one `20 + 8 + 16` track (the disclosure first,
 * then the checkbox), because the column gap is too wide a gutter between a
 * disclosure chevron and the checkbox it belongs with.
 */
export const LEADING_TRACK_PX = 20;
export const SELECT_TRACK_PX = 16;
export const LEADING_SELECT_GAP_PX = 8;
export const LEADING_SELECT_TRACK_PX = LEADING_TRACK_PX + LEADING_SELECT_GAP_PX + SELECT_TRACK_PX;
export const TRAILING_TRACK_PX = 36;

/** Pixel mirrors of the `--table-gap` / `--table-gutter` tokens in app.css, for min-width arithmetic. */
export const TABLE_GAP_PX = 20;
export const TABLE_GUTTER_PX = 16;

/**
 * The header's column rule: a hairline dropped into the middle of the
 * `--table-gap`, so it separates one column group from the next without
 * stealing width from either.
 *
 * Header only. A full grid of rules would box every cell in and make the eye
 * cross a bar per column while reading one row - the body stays open, and the
 * rules only do their work where the columns are being named.
 *
 * `inset-y-2` rather than `inset-y-0`: a rule that runs the full header height
 * meets the header's own bottom border and reads as a table grid. Held off both
 * edges it reads as a separator, and it keeps its proportion across both
 * densities (20px of a 36px header, 24px of a 40px one).
 */
const HEADER_RULE_CLASS =
  "relative before:pointer-events-none before:absolute before:inset-y-2 before:left-[calc(var(--table-gap)/-2)] before:w-[var(--stroke-border)] before:bg-[var(--border-subtle)] before:content-['']";

/** Grid track list shared by the header row and every body row. */
export function buildGridTemplate(
  columns: readonly Pick<ColumnDef<unknown>, "width">[],
  leading: boolean,
  selectable: boolean,
  trailing: boolean,
): string {
  const tracks: string[] = [];
  if (leading && selectable) tracks.push(`${LEADING_SELECT_TRACK_PX}px`);
  else if (leading) tracks.push(`${LEADING_TRACK_PX}px`);
  else if (selectable) tracks.push(`${SELECT_TRACK_PX}px`);
  tracks.push(...columns.map((c) => c.width));
  if (trailing) tracks.push(`${TRAILING_TRACK_PX}px`);
  return tracks.join(" ");
}

/**
 * The row's activation control lives inside the row, in its first cell, so it
 * is part of the table a screen reader walks rather than a stray link between
 * rows. It is positioned against the row, so it still covers all of it, and
 * sits under the cell content (z -1 in the row's own stacking context) so the
 * controls in cells stay clickable. The row turns pointer events off; this
 * turns them back on so a click anywhere else in the row lands here.
 */
const ROW_ACTIVATION_CLASS = cn(TABLE_ROW_FOCUS_CLASS, "-z-1 pointer-events-auto");

/**
 * The full-bleed row link. With `onSelect` the row belongs to a surface that
 * previews in place and also has a detail page: a plain left click previews,
 * and a double click, a modified click or a keyboard activation follows the
 * link, so the page stays reachable and openable in a new tab.
 */
function RowLink({ to, ariaLabel, onSelect }: { to: string; ariaLabel: string; onSelect?: () => void }) {
  const navigate = useNavigate();
  return (
    <Link
      to={to}
      aria-label={ariaLabel}
      onClick={
        onSelect
          ? (e) => {
              if (!isPlainRowClick(e)) return;
              e.preventDefault();
              onSelect();
            }
          : undefined
      }
      onDoubleClick={onSelect ? () => navigate(to) : undefined}
      className={ROW_ACTIVATION_CLASS}
    />
  );
}

/**
 * The cell that carries the disclosure and/or the checkbox, laid out the
 * same way in the header (spacer + select-all) and in every row (disclosure +
 * select-row) so the two checkboxes sit on one vertical line.
 */
function LeadingSelectCell({
  role,
  activation,
  leading,
  checkbox,
}: {
  role: "cell" | "columnheader";
  activation?: ReactNode;
  leading: ReactNode;
  checkbox: ReactNode;
}) {
  return (
    <div role={role} className="flex items-center pointer-events-auto" style={{ gap: LEADING_SELECT_GAP_PX }}>
      {activation}
      <div className="flex shrink-0 items-center justify-center" style={{ width: LEADING_TRACK_PX }}>
        {leading}
      </div>
      <div className="flex shrink-0 items-center" style={{ width: SELECT_TRACK_PX }}>
        {checkbox}
      </div>
    </div>
  );
}

// Sorting, selection, and activation are all controlled by the caller; this
// component only derives the shapes (grid template, sort button state,
// checkbox tri-state) from the props it is given.
/**
 * A table for lists of records, with sortable columns, row selection, and
 * bulk actions.
 *
 * It lays rows out on a CSS grid, so columns align across rows, and uses the
 * ARIA table roles, so assistive technology reads it as a table. Each entry in
 * `columns` gives a `key`, a `label`, a grid track `width` such as
 * `minmax(220px,2fr)`, and a `cell` that renders the value. The cell
 * components below, such as `IdentityCell` and `DateCell`, keep columns
 * consistent from one table to the next.
 *
 * Sorting is controlled: pass `sort` and `onSortChange`. A column with a
 * `compare` function sorts in the browser; leave `compare` out when the server
 * sorts, and fetch the sorted rows in `onSortChange`. Set `sortable: false` on
 * a column that cannot sort, and `firstDir: "desc"` on number and date
 * columns, which people usually want largest or newest first.
 *
 * Rows are selectable by default, with a checkbox column and a select-all
 * checkbox in the header. Pass `selected` and `onSelectedChange` to control
 * the selection, and `bulkActions` to show a floating bar of actions while
 * rows are selected. Set `selectable={false}` only for a table with no row
 * actions at all.
 *
 * `activate` decides what a click on a row does: `navigate` makes each row a
 * link, and `select` calls your handler, for a table that opens rows in a side
 * panel. For a surface with both a panel and a detail page, give `navigate` an
 * `onSelect` as well: a click previews the row, while a double click, a
 * modified click, or the keyboard follows the link.
 *
 * `container="card"` puts the table on a bordered card that scrolls sideways
 * when its columns are wider than the card; the default, `page`, sits flush
 * on the page. `density="comfortable"` makes 64px rows, for libraries.
 * `toolbar` renders above the table, `footer` in a bar that stays at the
 * bottom as the rows scroll, and `empty` in place of the rows when there are
 * none.
 */
export function DataTable<Row>({
  rows,
  rowKey,
  columns,
  ariaLabel,
  container = "page",
  density = "default",
  sort,
  onSortChange,
  activate,
  activeRowKey,
  hoveredRowKey,
  onRowHover,
  selectable = true,
  selected = EMPTY_SELECTION,
  onSelectedChange,
  bulkActions,
  leading,
  trailing,
  rowFooter,
  rowGroupHeader,
  rowMinWidthClass,
  toolbar,
  footer,
  empty,
}: DataTableProps<Row>) {
  const { t } = useTranslation("common");
  const sortedRows = useMemo(() => sortRows(rows, columns, sort), [rows, columns, sort]);
  const allKeys = useMemo(() => sortedRows.map(rowKey), [sortedRows, rowKey]);
  const gridTemplateColumns = useMemo(
    () => buildGridTemplate(columns, Boolean(leading), selectable, Boolean(trailing)),
    [columns, leading, selectable, trailing],
  );
  // The header's first column carries a rule only when a leading/selection
  // track sits to its left; otherwise there is nothing to separate it from and
  // the rule would fall in the outer gutter.
  const hasLeadingTrack = Boolean(leading) || selectable;
  // Cells per body row, for the full-width empty, row-footer and footer cells.
  const colCount = (hasLeadingTrack ? 1 : 0) + columns.length + (trailing ? 1 : 0);
  const comfortable = density === "comfortable";
  const rowGridStyle = {
    gridTemplateColumns,
    columnGap: "var(--table-gap)",
    paddingInline: "var(--table-gutter)",
    minHeight: comfortable ? "var(--table-row-h-comfortable)" : "var(--table-row-h)",
  };
  const headerGridStyle = {
    gridTemplateColumns,
    columnGap: "var(--table-gap)",
    paddingInline: "var(--table-gutter)",
    minHeight: comfortable ? "var(--table-header-h-comfortable)" : "var(--table-header-h)",
  };

  const allSelectionState = selectionState(selected, allKeys);
  const isEmpty = sortedRows.length === 0 && empty;

  function handleSelectAll() {
    onSelectedChange?.(toggleAll(selected, allKeys));
  }
  function handleSelectRow(key: string) {
    onSelectedChange?.(toggleKey(selected, key));
  }

  const selectAllCheckbox = selectable ? (
    <Checkbox
      ariaLabel={t("common.selectAll", "Select all")}
      checked={allSelectionState === "all"}
      indeterminate={allSelectionState === "some"}
      onChange={handleSelectAll}
    />
  ) : null;

  return (
    <div className="relative">
      {toolbar}
      <div
        role="table"
        aria-label={ariaLabel}
        className={cn(
          container === "card" &&
            // A plain `overflow-x-auto` alone would silently clip vertically too:
            // per the CSS overflow spec, a non-visible x-axis force-promotes a
            // `visible` y-axis to `auto`, which can break `position: sticky` on
            // the header below (its scroll-ancestor becomes this box, whose own
            // scrollport never moves). Spelling out `overflow-y-hidden`
            // explicitly avoids that promotion entirely - and it changes nothing
            // for the header, because this box was already `overflow: hidden` on
            // both axes (a scroll container either way) before this fix. Net
            // effect: the header's scroll-ancestor status is unchanged, and the
            // rows now get a real horizontal scrollbar instead of clipping with
            // none at all.
            "overflow-x-auto overflow-y-hidden rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]",
        )}
      >
        <div
          role="row"
          // The scroll fade masks the scrollport, sticky children included, so
          // an unmarked header washes out as soon as the rows start moving and
          // the row sliding under it shows straight through. This tells the
          // fade to start below the header instead (see `use-scroll-fade`).
          {...{ [SCROLL_FADE_INSET_ATTR]: "top" }}
          className={cn(
            "sticky top-0 z-[2] grid border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]",
            rowMinWidthClass,
          )}
          style={headerGridStyle}
        >
          {leading && selectable ? (
            <LeadingSelectCell role="columnheader" leading={null} checkbox={selectAllCheckbox} />
          ) : leading ? (
            // Every body row has a cell here, so the header names the track too (visually empty).
            <div role="columnheader">
              <span className="sr-only">{t("ui.table.expandColumn", "Expand")}</span>
            </div>
          ) : selectable ? (
            <div role="columnheader" className="flex items-center pointer-events-auto">
              {selectAllCheckbox}
            </div>
          ) : null}
          {columns.map((col, index) => {
            const sortable = col.sortable !== false;
            const active = sort?.key === col.key;
            const dir = active && sort ? sort.dir : "asc";
            return (
              <div
                key={col.key}
                role="columnheader"
                aria-sort={sortable ? ariaSort(sort, col.key) : undefined}
                className={cn(
                  "flex min-w-0 items-center text-[11px] font-semibold text-[var(--text-muted)]",
                  col.align === "end" && "justify-end",
                  (index > 0 || hasLeadingTrack) && HEADER_RULE_CLASS,
                )}
              >
                {sortable ? (
                  <button
                    type="button"
                    onClick={() => onSortChange(nextSort(sort, col))}
                    aria-label={t("ui.table.sortBy", "Sort by {{label}}", { label: col.label })}
                    className={cn(
                      "group/sort -my-1 inline-flex min-w-0 max-w-full items-center gap-1 rounded-[4px] py-1 outline-none transition-colors duration-fast ease-out focus-visible:shadow-[var(--shadow-focus)]",
                      col.align === "end" ? "justify-end" : "justify-start",
                      !active && "hover:text-[var(--text-secondary)]",
                    )}
                  >
                    <span className={cn("truncate", active && "text-[var(--text-primary)]")}>{col.label}</span>
                    <TableSortGlyph active={active} dir={dir} />
                  </button>
                ) : (
                  <span className="truncate">{col.label}</span>
                )}
              </div>
            );
          })}
          {trailing ? (
            <div role="columnheader">
              <span className="sr-only">{t("ui.table.actionsColumn", "Actions")}</span>
            </div>
          ) : null}
        </div>

        {isEmpty ? (
          <div role="row">
            <div role="cell" aria-colspan={colCount}>
              <EmptyState icon={empty.icon} title={empty.title} description={empty.body} actions={empty.cta} />
            </div>
          </div>
        ) : (
          sortedRows.map((row, index) => {
            const key = rowKey(row);
            const isSelected = selectable && selected.has(key);
            const isActive = activeRowKey != null && activeRowKey === key;
            const isLast = index === sortedRows.length - 1;
            const rowAriaLabel = activate.ariaLabel(row);
            const groupBand = rowGroupHeader?.(row, index);
            const rowFooterContent = rowFooter?.(row);
            const activation =
              activate.kind === "navigate" ? (
                <RowLink
                  to={activate.to(row)}
                  ariaLabel={rowAriaLabel}
                  onSelect={activate.onSelect ? () => activate.onSelect?.(row) : undefined}
                />
              ) : (
                <button
                  type="button"
                  aria-label={rowAriaLabel}
                  onClick={() => activate.onSelect(row)}
                  className={ROW_ACTIVATION_CLASS}
                />
              );
            const rowCheckbox = selectable ? (
              <Checkbox
                ariaLabel={t("ui.table.selectRow", "Select {{name}}", { name: rowAriaLabel })}
                checked={isSelected}
                onChange={() => handleSelectRow(key)}
                className={cn(!isSelected && "opacity-55 group-hover/row:opacity-100")}
              />
            ) : null;
            return (
              <Fragment key={key}>
                {groupBand ? (
                  // `role="presentation"`: a band is a heading over the rows
                  // below it, not a row of the table, so it must not land in
                  // the row count a screen reader reads out.
                  <div
                    role="presentation"
                    className={cn(
                      "flex items-center gap-2 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-[var(--table-gutter)] py-1.5",
                      rowMinWidthClass,
                    )}
                  >
                    {groupBand}
                  </div>
                ) : null}
                <TableRow
                  id={key}
                  className={cn(rowMinWidthClass, isSelected && "bg-[var(--row-selected)]", isActive && "bg-[var(--row-active)]")}
                  // The divider runs under every row in the `page` container,
                  // and is suppressed on the last row in `card`,
                  // where it would otherwise double up with the card's own
                  // bottom edge (or the footer's top border).
                  divider={!(container === "card" && isLast)}
                  footer={
                    rowFooterContent ? (
                      <div role="row">
                        <div role="cell" aria-colspan={colCount}>
                          {rowFooterContent}
                        </div>
                      </div>
                    ) : undefined
                  }
                  hovered={hoveredRowKey != null && hoveredRowKey === key}
                  onMouseEnter={onRowHover ? () => onRowHover(row) : undefined}
                  onMouseLeave={onRowHover ? () => onRowHover(null) : undefined}
                >
                  {/* Selection is the row checkbox's checked state; aria-selected
                      belongs to grids, not to a plain table's rows. */}
                  <div
                    role="row"
                    aria-current={isActive ? "true" : undefined}
                    className="relative z-10 grid pointer-events-none"
                    style={rowGridStyle}
                  >
                    {leading && selectable ? (
                      <LeadingSelectCell role="cell" activation={activation} leading={leading(row)} checkbox={rowCheckbox} />
                    ) : leading ? (
                      <div role="cell" className="flex items-center pointer-events-auto">
                        {activation}
                        {leading(row)}
                      </div>
                    ) : selectable ? (
                      <div role="cell" className="flex items-center pointer-events-auto">
                        {activation}
                        {rowCheckbox}
                      </div>
                    ) : null}
                    {columns.map((col, colIndex) => (
                      <div
                        key={col.key}
                        role="cell"
                        // The row grid is `pointer-events-none` so clicks fall
                        // through to the full-bleed overlay link beneath it.
                        // Interactive content inside a cell (a link, a button)
                        // opts back in here, so it is never click-dead.
                        className={cn(
                          "flex min-w-0 items-center [&_a]:pointer-events-auto [&_button]:pointer-events-auto",
                          col.align === "end" && "justify-end text-right",
                        )}
                      >
                        {colIndex === 0 && !hasLeadingTrack ? activation : null}
                        {col.cell(row)}
                      </div>
                    ))}
                    {trailing ? (
                      <div role="cell" className="flex items-center justify-end pointer-events-auto">
                        {trailing(row)}
                      </div>
                    ) : null}
                  </div>
                </TableRow>
              </Fragment>
            );
          })
        )}

        {footer ? (
          // A row like any other, so its controls (Load more) sit in a cell.
          // The cell stretches to the row's min-height and centres the content
          // exactly as the single flex box this used to be.
          <div
            role="row"
            {...{ [SCROLL_FADE_INSET_ATTR]: "bottom" }}
            className="sticky bottom-0 z-[2] flex border-t border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
            style={{ minHeight: "var(--table-footer-h)" }}
          >
            <div
              role="cell"
              aria-colspan={colCount}
              className="flex flex-1 items-center gap-2 px-[var(--table-gutter)] py-1 text-small text-[var(--text-muted)]"
            >
              {footer}
            </div>
          </div>
        ) : null}
      </div>

      {selectable && bulkActions?.length ? (
        <BulkBar
          count={selected.size}
          keys={[...selected]}
          actions={bulkActions}
          onClear={() => onSelectedChange?.(new Set())}
        />
      ) : null}
    </div>
  );
}
