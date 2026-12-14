/**
 * The dataroom picker the composer tab opens: which part of the dataroom the
 * next turn reads.
 *
 * One panel that drills into folders in place, rather than the cascade of
 * hover flyouts it replaced. The cascade opened a new panel beside every
 * folder the pointer crossed, so a three-deep path spread across the chat and
 * a diagonal sweep toward a submenu closed it. Here a folder's chevron swaps
 * the list for that folder's contents, and a back button and a path header
 * climb out again, so the panel never moves.
 *
 * Owns only navigation and the search box. Every selection change is a
 * callback, so the route's `useDataroomSelection` stays the single source of
 * truth for the scope.
 */
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, Folder } from "lucide-react";

import type { DataroomFile, DataroomFolder } from "~/components/dataroom/dataroom-data";
import { KIND_ICON } from "~/components/dataroom/dataroom-cards";
import {
  DataroomPickerBreadcrumb,
  DataroomPickerDivider,
  DataroomPickerEmptyLine,
} from "~/components/dataroom/dataroom-picker-parts";
import { Button } from "~/components/ui/atoms/button";
import { CheckboxMark } from "~/components/ui/atoms/checkbox";
import { MENU_ICON_CLASS } from "~/components/ui/molecules/menu";
import { SearchInput } from "~/components/ui/molecules/search-input";
import type { FolderSelectionState } from "~/lib/dataroom-selection";
import { cn } from "~/utils/cn";
import { buildDataroomIndex, summarizeContext } from "./chat-dataroom-picker-core";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export type DataroomPickerProps = {
  folders: DataroomFolder[];
  files: DataroomFile[];
  rootId: string;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  isFileSelected: (id: string) => boolean;
  folderState: (id: string) => FolderSelectionState;
  onToggleFile: (id: string) => void;
  onToggleFolder: (id: string) => void;
};

const ROW_SELECTOR = "[data-picker-row]";

function rowsIn(container: HTMLElement | null): HTMLElement[] {
  return container ? Array.from(container.querySelectorAll<HTMLElement>(ROW_SELECTOR)) : [];
}

export function DataroomPicker({
  folders,
  files,
  rootId,
  onSelectAll,
  onDeselectAll,
  isFileSelected,
  folderState,
  onToggleFile,
  onToggleFolder,
}: DataroomPickerProps) {
  const { t } = useTranslation("common");
  const index = useMemo(() => buildDataroomIndex(folders, files, rootId), [folders, files, rootId]);
  const [drillPath, setDrillPath] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [searchNode, setSearchNode] = useState<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  /**
   * Which row takes focus once the next level has rendered: the first row
   * after drilling in, the folder just left after climbing out. Set only by
   * keyboard navigation, so a pointer drill leaves focus where the click put
   * it instead of drawing a focus ring nobody asked for.
   */
  const pendingFocus = useRef<string | null>(null);

  // A refetch can delete a folder the panel is standing in. Fall back to the
  // root rather than render an empty level with a path to nowhere.
  const path = drillPath.every((id) => index.folderById.has(id)) ? drillPath : [];
  const currentId = path.at(-1) ?? null;
  const trimmed = query.trim();

  /**
   * Focus the search box once the panel is really in the document - the same
   * deferral the agent dropdown uses, because `Portal` attaches its container
   * after its children's commit and focusing a detached node is a no-op.
   */
  useEffect(() => {
    searchNode?.focus();
  }, [searchNode]);

  // Every level starts at its top, not at the scroll offset of the last one.
  // Declared before the focus pass, which may then scroll a row into view.
  useLayoutEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [currentId, trimmed]);

  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    const rows = rowsIn(listRef.current);
    (rows.find((row) => row.dataset.pickerRow === target) ?? rows[0])?.focus();
  }, [currentId, trimmed]);

  const summary = useMemo(() => summarizeContext(files, isFileSelected), [files, isFileSelected]);

  const drillInto = (folderId: string, viaKeyboard: boolean) => {
    if (viaKeyboard) pendingFocus.current = "";
    setDrillPath(index.pathIds(folderId));
    setQuery("");
  };

  /** Climb to `depth` (0 is the root), focusing the folder that was left. */
  const climbTo = (depth: number, viaKeyboard: boolean) => {
    if (viaKeyboard) pendingFocus.current = path[depth] ?? "";
    setDrillPath(path.slice(0, depth));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const rows = rowsIn(listRef.current);
    const at = rows.indexOf(target);
    const inSearch = target === searchNode;
    let handled = true;
    if (event.key === "ArrowDown" && (inSearch || at >= 0)) {
      rows[inSearch ? 0 : Math.min(at + 1, rows.length - 1)]?.focus();
    } else if (event.key === "ArrowUp" && at >= 0) {
      if (at === 0) searchNode?.focus();
      else rows[at - 1]?.focus();
    } else if (event.key === "ArrowRight" && at >= 0 && target.dataset.drill) {
      drillInto(target.dataset.drill, true);
    } else if (event.key === "ArrowLeft" && at >= 0 && path.length > 0 && !trimmed) {
      climbTo(path.length - 1, true);
    } else {
      handled = false;
    }
    if (handled) event.preventDefault();
  };

  const folderRow = (folder: DataroomFolder, location?: string[]) => (
    <PickerRow
      key={`folder:${folder.id}`}
      id={folder.id}
      name={folder.name}
      icon={<Folder />}
      state={folderState(folder.id)}
      count={index.fileCount(folder.id)}
      location={location}
      onToggle={() => onToggleFolder(folder.id)}
      onDrill={(viaKeyboard) => drillInto(folder.id, viaKeyboard)}
      drillLabel={t("chat.dataroom.openFolder", { name: folder.name })}
    />
  );

  const fileRow = (file: DataroomFile, location?: string[]) => {
    const Icon = KIND_ICON[file.kind] ?? KIND_ICON.pdf;
    return (
      <PickerRow
        key={`file:${file.id}`}
        id={file.id}
        name={file.name}
        icon={<Icon />}
        state={isFileSelected(file.id) ? "all" : "none"}
        location={location}
        onToggle={() => onToggleFile(file.id)}
      />
    );
  };

  const body = (() => {
    if (trimmed) {
      const hits = index.search(trimmed);
      if (hits.folders.length === 0 && hits.files.length === 0) {
        return <DataroomPickerEmptyLine>{t("chat.noMatches")}</DataroomPickerEmptyLine>;
      }
      // A top-level hit has no path to show, so it names its section instead.
      const where = (hit: { path: string[]; section: string }) =>
        hit.path.length > 0 ? hit.path : [t(`dataroom.${hit.section}`)];
      return (
        <>
          {hits.folders.map((hit) => folderRow(hit.item, where(hit)))}
          {hits.folders.length > 0 && hits.files.length > 0 && <DataroomPickerDivider />}
          {hits.files.map((hit) => fileRow(hit.item, where(hit)))}
        </>
      );
    }
    if (currentId) {
      const level = index.level(currentId);
      if (level.folders.length === 0 && level.files.length === 0) {
        return <DataroomPickerEmptyLine>{t("chat.emptyFolder")}</DataroomPickerEmptyLine>;
      }
      return (
        <>
          {level.folders.map((folder) => folderRow(folder))}
          {level.folders.length > 0 && level.files.length > 0 && <DataroomPickerDivider />}
          {level.files.map((file) => fileRow(file))}
        </>
      );
    }
    if (index.sections.length === 0) {
      return <DataroomPickerEmptyLine>{t("chat.noFoldersAvailable")}</DataroomPickerEmptyLine>;
    }
    return index.sections.map((section, position) => (
      <div key={section.key} role="group" aria-labelledby={`dataroom-picker-${section.key}`}>
        <p
          id={`dataroom-picker-${section.key}`}
          className={cn(
            "px-[8px] pb-[2px] text-[11px] font-semibold uppercase text-[var(--text-muted)]",
            position === 0 ? "pt-[4px]" : "pt-[10px]",
          )}
        >
          {t(`dataroom.${section.key}`)}
        </p>
        {section.folders.map((folder) => folderRow(folder))}
        {section.files.map((file) => fileRow(file))}
      </div>
    ));
  })();

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      <div role="group" aria-label={t("chat.dataroom.scope")} className="grid shrink-0 grid-cols-2 gap-[4px] p-[4px]">
        <Button size="xs" variant="outline" onClick={onSelectAll}>
          {t("common.selectAll")}
        </Button>
        <Button size="xs" variant="outline" onClick={onDeselectAll}>
          {t("common.deselectAll")}
        </Button>
      </div>

      <div className="shrink-0 px-[4px] pb-[4px]">
        <SearchInput
          size="sm"
          ref={setSearchNode}
          value={query}
          onValueChange={setQuery}
          placeholder={t("chat.searchDataroom")}
          aria-label={t("chat.searchDataroom")}
        />
      </div>

      {!trimmed && path.length > 0 && (
        <DataroomPickerBreadcrumb
          path={path}
          nameOf={(id) => index.folderById.get(id)?.name ?? ""}
          onClimb={climbTo}
        />
      )}

      <div
        ref={listRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        style={{ scrollbarColor: "var(--border-default) transparent" }}
      >
        {body}
      </div>

      <div className="mt-[4px] h-[var(--stroke-border)] shrink-0 bg-[var(--border-subtle)]" />
      <p aria-live="polite" className="shrink-0 px-[8px] pb-[4px] pt-[8px] text-small text-[var(--text-muted)]">
        {summary.kind === "all"
          ? t("chat.dataroom.contextAll", { count: summary.total })
          : summary.kind === "some"
            ? t("chat.dataroom.contextSome", { selected: summary.selected, total: summary.total })
            : t("chat.dataroom.contextNone")}
      </p>
    </div>
  );
}

/**
 * One file or folder. The row body is the checkbox - `role="checkbox"` on a
 * full-width button, so the whole line is the hit target rather than a 16px
 * square - and a folder adds a separate chevron that drills in. Hover paints
 * the `li`, so the chevron sits inside the same highlight as the label.
 */
function PickerRow({
  id,
  name,
  icon,
  state,
  count,
  location,
  onToggle,
  onDrill,
  drillLabel,
}: {
  id: string;
  name: string;
  icon: ReactNode;
  state: FolderSelectionState;
  /** Files under a folder. Absent for a file row. */
  count?: number;
  /** Ancestor names, shown on search hits so two same-named items differ. */
  location?: string[];
  onToggle: () => void;
  onDrill?: (viaKeyboard: boolean) => void;
  drillLabel?: string;
}) {
  return (
    <div className="flex items-center rounded-[8px] hover:bg-[var(--bg-tertiary)]">
      <button
        type="button"
        role="checkbox"
        aria-checked={state === "some" ? "mixed" : state === "all"}
        data-picker-row={id}
        data-drill={onDrill ? id : undefined}
        onClick={onToggle}
        className="flex min-w-0 flex-1 items-center gap-[8px] rounded-[8px] px-[8px] py-[6px] text-left text-small text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        <CheckboxMark checked={state === "all"} indeterminate={state === "some"} />
        <span aria-hidden className={MENU_ICON_CLASS}>
          {icon}
        </span>
        {/* `flex-auto`, not `flex-1`: with a zero basis the name only got
            what the location left over, so a long path ate a long name. Both
            at their content width, they now give way in proportion. */}
        <span className="min-w-0 flex-auto truncate">{name}</span>
        {location && location.length > 0 && (
          // Truncated from the START, so the folder the item actually sits in
          // survives and the root-most segments are what turn into "…". The
          // RTL box puts the ellipsis on the left; `bdi` keeps the path itself
          // reading left to right.
          <Tooltip label={location.join(" / ")}>
            <span
              className="min-w-0 max-w-[60%] truncate text-left text-[var(--text-muted)] [direction:rtl]"
            >
              <bdi>{location.join(" / ")}</bdi>
            </span>
          </Tooltip>
        )}
        {count !== undefined && (
          <span className="shrink-0 tabular-nums text-[var(--text-muted)]">{count}</span>
        )}
      </button>
      {onDrill && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={drillLabel}
          onClick={(e) => onDrill(e.detail === 0)}
          className="mr-[2px] flex size-[28px] shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors duration-fast ease-out hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        >
          <ChevronRight className="size-[15px]" strokeWidth={2} aria-hidden />
        </button>
      )}
    </div>
  );
}
