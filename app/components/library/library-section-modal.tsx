import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { ViewToggle } from "~/components/ui/molecules/view-toggle";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";
import {
  readStoredSelectorView,
  writeStoredSelectorView,
  type SelectorView,
} from "~/components/chat/agent-selector-logic";
import { LIBRARY_SECTION_GRID_CLASS } from "~/components/library/library-section";

const PAGE_SIZE = 24;

/**
 * The full set behind a library shelf, in a modal: a grid of cards or a list,
 * which the reader switches between and the modal remembers. It shows 24 items
 * at a time and loads more as the reader scrolls, asking the caller for the
 * next page when it runs out.
 */
export function LibrarySectionModal<T>({
  open,
  title,
  items,
  renderCard,
  renderList,
  onClose,
  viewStorageKey,
  onLoadMore,
  serverHasMore,
  loadingMore,
  total,
}: {
  open: boolean;
  title: string;
  items: T[];
  renderCard: (item: T) => ReactNode;
  renderList: (items: T[]) => ReactNode;
  onClose: () => void;
  viewStorageKey: string;
  onLoadMore?: () => void;
  serverHasMore?: boolean;
  loadingMore?: boolean;
  total?: number | null;
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<SelectorView>("grid");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // State, not a ref: the Modal portals its content a render after `open`
  // turns true, so the observer starts when the sentinel arrives.
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    const stored = readStoredSelectorView(viewStorageKey);
    if (stored) setView(stored);
  }, [viewStorageKey]);

  useEffect(() => {
    if (open) setVisibleCount(PAGE_SIZE);
  }, [open, title]);

  const clientHasMore = visibleCount < items.length;
  const hasMore = clientHasMore || !!serverHasMore;

  const loadMore = useCallback(() => {
    if (clientHasMore) {
      setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, items.length));
      return;
    }
    if (serverHasMore && onLoadMore && !loadingMore) onLoadMore();
  }, [clientHasMore, items.length, serverHasMore, onLoadMore, loadingMore]);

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

  const handleViewChange = (next: SelectorView) => {
    setView(next);
    writeStoredSelectorView(next, viewStorageKey);
  };

  return (
    <Modal open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <ModalContent size="xl">
        <ModalHeader
          className="border-b border-solid border-[var(--border-subtle)] pb-4"
          actions={<ViewToggle size="sm" value={view} onValueChange={handleViewChange} />}
        >
          <ModalTitle className="truncate">{title}</ModalTitle>
          <ModalDescription className="tabular-nums">{total ?? items.length}</ModalDescription>
        </ModalHeader>

        {/* mt-0: the body's usual pull-up for focus rings would let scrolled
            cards paint over the header's divider. */}
        <ModalBody scrollRef={scrollRef} className="mt-0 overscroll-none p-0">
          {view === "grid" ? (
            // Padding on the container, not the grid, so the column steps read the cards' own width.
            <div className="@container p-5">
              <div className={LIBRARY_SECTION_GRID_CLASS}>
                {items.slice(0, visibleCount).map((item) => renderCard(item))}
              </div>
            </div>
          ) : (
            renderList(items.slice(0, visibleCount))
          )}
          {hasMore ? (
            <div ref={setSentinel} className="flex justify-center py-6">
              <p className="text-small text-[var(--text-muted)]">
                {loadingMore ? t("common.loadingMore") : t("common.scrollForMore")}
              </p>
            </div>
          ) : null}
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
