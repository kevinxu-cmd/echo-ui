import { useTranslation } from "react-i18next";

import { SearchInput } from "~/components/ui/molecules/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/molecules/select";

export type TypeFilter = "all" | "folder" | "file" | "connector";
export type SortOrder = "recent" | "name";

/** The toolbar look over the Select field: a 32px secondary pill sized to its value. */
const SELECT_CLASS =
  "w-auto shrink-0 cursor-pointer rounded-[10px] border-[var(--border-subtle)] bg-[var(--bg-secondary)] font-medium hover:border-[var(--border-default)]";

/** The dataroom's search, type filter and sort, above the grid. */
export function SearchRow({
  search,
  onSearch,
  typeFilter,
  onTypeFilter,
  showTypeFilter,
  sortOrder,
  onSortOrder,
}: {
  search: string;
  onSearch: (value: string) => void;
  typeFilter: TypeFilter;
  onTypeFilter: (value: TypeFilter) => void;
  showTypeFilter: boolean;
  sortOrder: SortOrder;
  onSortOrder: (value: SortOrder) => void;
}) {
  const { t } = useTranslation();
  return (
    // The wrapper only carries the divider; the row below renders at exactly
    // 48px tall (8 + 32 + 8) so it aligns with the side-panel headers.
    <div className="shrink-0 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      <div className="flex w-full items-center gap-2 px-2 py-2">
        {/* The tour spotlights the frame; SearchInput spreads extra props onto the inner input. */}
        <div data-tour="dataroom-search" className="flex min-w-0 flex-1">
          <SearchInput
            className="flex-1"
            value={search}
            onValueChange={onSearch}
            placeholder={t("dataroom.searchPlaceholder")}
            aria-label={t("dataroom.searchAriaLabel")}
          />
        </div>
        {showTypeFilter && (
          <Select value={typeFilter} onValueChange={(value) => onTypeFilter(value as TypeFilter)}>
            <SelectTrigger size="sm" className={SELECT_CLASS} aria-label={t("dataroom.filterByTypeAriaLabel")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="all">{t("dataroom.allTypes")}</SelectItem>
              <SelectItem value="folder">{t("dataroom.typeFolders")}</SelectItem>
              <SelectItem value="file">{t("dataroom.typeFiles")}</SelectItem>
              <SelectItem value="connector">{t("dataroom.connectors")}</SelectItem>
            </SelectContent>
          </Select>
        )}
        <Select value={sortOrder} onValueChange={(value) => onSortOrder(value as SortOrder)}>
          <SelectTrigger size="sm" className={SELECT_CLASS} aria-label={t("dataroom.sortOrderAriaLabel")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="recent">{t("dataroom.mostRecent")}</SelectItem>
            <SelectItem value="name">{t("dataroom.nameAZ")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
