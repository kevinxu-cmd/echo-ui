import { ChevronDown, ChevronsUpDown, ChevronUp } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "~/utils/cn";

export type SortDir = "asc" | "desc";
export type ColSort<K extends string = string> = { key: K; dir: SortDir };

/**
 * `aria-sort` for a sortable column header: the active column says which way
 * it sorts, every other sortable column says "none". Leave it off headers that
 * do not sort at all.
 */
export function ariaSort(sort: ColSort | null | undefined, key: string): "ascending" | "descending" | "none" {
  if (sort?.key !== key) return "none";
  return sort.dir === "asc" ? "ascending" : "descending";
}

/**
 * Direction glyph for a sortable column header: ChevronsUpDown at rest (the
 * "this column sorts" affordance, brightened on header hover) and a bolder
 * single chevron on the active column.
 */
export function SortGlyph({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) {
    return (
      <ChevronsUpDown
        className="size-3 shrink-0 opacity-60 transition-opacity duration-fast ease-out group-hover/sort:opacity-100"
        strokeWidth={2}
        aria-hidden
      />
    );
  }
  const Glyph = dir === "asc" ? ChevronUp : ChevronDown;
  return (
    <Glyph className="size-3 shrink-0 text-[var(--text-primary)]" strokeWidth={2.5} aria-hidden />
  );
}

/**
 * Sortable column header button for grid/table listings (Agent Library, chat
 * setup selector). Idle columns sit at `--text-muted` and lift to
 * `--text-secondary` on hover; the active column reads at `--text-secondary`
 * with a direction chevron.
 *
 * `aria-sort` is only valid on a column header, and the grids this sits in
 * today are not ARIA tables, so the button carries the sort state in its own
 * name. Inside a real table, put `aria-sort={ariaSort(sort, key)}` on the
 * header cell instead (DataTable does).
 */
export function SortHeaderCell<K extends string>({
  label,
  sortKey,
  align,
  sort,
  onSort,
  className,
}: {
  label: string;
  sortKey: K;
  align?: "end";
  sort: ColSort<K>;
  onSort: (key: K) => void;
  className?: string;
}) {
  const { t } = useTranslation("common");
  const active = sort.key === sortKey;
  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      aria-label={
        !active
          ? t("ui.table.sortBy", "Sort by {{label}}", { label })
          : sort.dir === "asc"
            ? t("ui.table.sortedAscending", "Sort by {{label}}, ascending", { label })
            : t("ui.table.sortedDescending", "Sort by {{label}}, descending", { label })
      }
      className={cn(
        "group/sort -my-1 inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-[4px] py-1 text-left outline-none transition-colors duration-fast ease-out focus-visible:shadow-[var(--shadow-focus)]",
        align === "end" ? "justify-end" : "justify-start",
        active
          ? "text-[var(--text-secondary)]"
          : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
        className,
      )}
    >
      <span className="truncate">{label}</span>
      <SortGlyph active={active} dir={sort.dir} />
    </button>
  );
}
