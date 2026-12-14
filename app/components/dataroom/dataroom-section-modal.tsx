import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";
import { useMarqueeSelect } from "~/components/dataroom/use-marquee-select";
import {
  AddFolderShortcutsCard,
  AddResourceTile,
  FileCard,
  FolderCard,
  RESOURCE_GRID_CLASS,
  type ResourceHandlers,
} from "~/components/dataroom/dataroom-cards";
import type { DataroomFile, DataroomFolder } from "~/components/dataroom/dataroom-data";

const PAGE_SIZE = 20;

export type DataroomSectionModalState =
  | {
      kind: "folders";
      title: string;
      folders: DataroomFolder[];
      createFolderParentId?: string;
      shortcutFolder?: DataroomFolder;
    }
  | {
      kind: "files";
      title: string;
      files: DataroomFile[];
      uploadFolder?: DataroomFolder;
    };

export function DataroomSectionModal({
  state,
  allFiles,
  selectionSet,
  activeId,
  processingFor,
  cardHandlers,
  onClose,
  onCreateFolder,
  onContextMenu,
  onLoadMore,
  serverHasMore,
  loadingMore,
  serverTotalFiles,
  onMarqueeSelect,
}: {
  state: DataroomSectionModalState | null;
  allFiles: DataroomFile[];
  selectionSet: Set<string>;
  /** Id of the resource whose quick view is open, for the active card state. */
  activeId?: string | null;
  processingFor: (file: DataroomFile) => "in_progress" | "failed" | null | undefined;
  cardHandlers: ResourceHandlers;
  onClose: () => void;
  onCreateFolder: (parentId: string) => void;
  /** Called when the modal needs more items from the server (files only). */
  onLoadMore?: () => void;
  /** Whether the server has more pages available (files only). */
  serverHasMore?: boolean;
  /** Whether a server fetch is in progress. */
  loadingMore?: boolean;
  /** Server-reported total file count (may exceed loaded items). */
  serverTotalFiles?: number;
  /** Called when the user drag-selects cards in the modal grid. */
  onMarqueeSelect?: (ids: string[]) => void;
  /** Right-click on a card; same menu the main grid opens. */
  onContextMenu?: (event: ReactMouseEvent<HTMLDivElement>) => void;
}) {
  const { t } = useTranslation("common");
  // The last state stays on screen while the dialog plays its exit.
  const [shown, setShown] = useState(state);
  if (state && state !== shown) setShown(state);
  const view = state ?? shown;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  // A callback ref: the body mounts a frame after `open`, inside Radix's portal.
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const handleMarqueeSelect = useCallback(
    (ids: string[]) => onMarqueeSelect?.(ids),
    [onMarqueeSelect],
  );
  const { marquee, onPointerDown: onGridPointerDown } = useMarqueeSelect(scrollRef, {
    onSelect: handleMarqueeSelect,
    enabled: !!onMarqueeSelect,
  });

  // Track the modal "identity" so we only reset visibleCount when a genuinely
  // new modal opens (different kind or title), not when files are appended.
  // From `view`, so closing does not trim the grid while it fades out.
  const modalIdentity = view ? `${view.kind}::${view.title}` : null;
  const prevModalIdentity = useRef(modalIdentity);
  useEffect(() => {
    if (modalIdentity !== prevModalIdentity.current) {
      setVisibleCount(PAGE_SIZE);
      prevModalIdentity.current = modalIdentity;
    }
  }, [modalIdentity]);

  const allItems = view
    ? view.kind === "folders"
      ? view.folders
      : view.files
    : [];
  const totalCount = view?.kind === "files" && serverTotalFiles != null ? serverTotalFiles : allItems.length;
  const clientHasMore = visibleCount < allItems.length;
  const hasMore = clientHasMore || (view?.kind === "files" && !!serverHasMore);

  const loadMore = useCallback(() => {
    if (clientHasMore) {
      setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, allItems.length));
    } else if (view?.kind === "files" && serverHasMore && onLoadMore && !loadingMore) {
      onLoadMore();
    }
  }, [allItems.length, clientHasMore, serverHasMore, onLoadMore, loadingMore, view?.kind]);

  useEffect(() => {
    if (!sentinel || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMore();
      },
      { root: scrollRef.current, rootMargin: "200px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sentinel, hasMore, loadMore]);

  const noun =
    view?.kind === "folders"
      ? totalCount === 1 ? t("dataroom.folder", "folder") : t("dataroom.folderPlural", "folders")
      : totalCount === 1 ? t("dataroom.file", "file") : t("dataroom.files", "files");

  return (
    <Modal open={state != null} onOpenChange={(next) => { if (!next) onClose(); }}>
      {view ? (
        <ModalContent size="xl">
          <ModalHeader className="items-center border-b border-solid border-[var(--border-subtle)] py-4">
            <ModalTitle className="truncate">{view.title}</ModalTitle>
            <ModalDescription className="tabular-nums">
              {totalCount} {noun}
            </ModalDescription>
          </ModalHeader>

          <ModalBody
            scrollRef={scrollRef}
            // mt-0: the header's divider is the edge here, so the body does not slide under it.
            className="relative mt-0 overscroll-none p-5"
            onPointerDown={onGridPointerDown}
            onContextMenu={onContextMenu}
          >
            {marquee && (
              <div
                className="pointer-events-none absolute z-10 rounded-[4px] border border-solid border-[var(--accent-orange)] bg-[var(--accent-orange)]/10"
                style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
                aria-hidden
              />
            )}
            <div className={RESOURCE_GRID_CLASS}>
              {view.kind === "folders"
                ? (view.folders.slice(0, visibleCount) as DataroomFolder[]).map((folder) => (
                    <FolderCard
                      key={folder.id}
                      folder={folder}
                      files={allFiles.filter((f) => f.folderIds.includes(folder.id))}
                      selected={selectionSet.has(folder.id)}
                      active={activeId === folder.id}
                      selectionSet={selectionSet}
                      {...cardHandlers}
                    />
                  ))
                : (view.files.slice(0, visibleCount) as DataroomFile[]).map((file) => (
                    <FileCard
                      key={file.id}
                      file={file}
                      selected={selectionSet.has(file.id)}
                      active={activeId === file.id}
                      processing={processingFor(file)}
                      {...cardHandlers}
                    />
                  ))}
              {view.kind === "folders" && view.shortcutFolder ? (
                <AddFolderShortcutsCard
                  folder={view.shortcutFolder}
                  onCreateFolder={() => onCreateFolder(view.createFolderParentId ?? view.shortcutFolder!.id)}
                  onResourceAction={cardHandlers.onResourceAction}
                />
              ) : null}
              {view.kind === "files" && view.uploadFolder ? (
                <AddResourceTile folder={view.uploadFolder} onResourceAction={cardHandlers.onResourceAction} />
              ) : null}
            </div>
            {hasMore ? (
              <div ref={setSentinel} className="flex justify-center py-6">
                <p className="text-small text-[var(--text-muted)]">
                  {loadingMore
                    ? t("dataroom.loadingMore", "Loading more…")
                    : t("dataroom.showingOfTotal", "Showing {{shown}} of {{total}}{{plus}} - scroll for more", { shown: Math.min(visibleCount, totalCount), total: totalCount, plus: serverHasMore ? "+" : "" })}
                </p>
              </div>
            ) : null}
          </ModalBody>
        </ModalContent>
      ) : null}
    </Modal>
  );
}
