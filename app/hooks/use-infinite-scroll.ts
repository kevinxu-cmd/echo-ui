import { useEffect, useRef, type RefObject } from "react";

export function useInfiniteScroll({
  rootRef,
  enabled,
  onLoadMore,
  rootMargin = "200px",
}: {
  rootRef?: RefObject<HTMLElement | null>;
  enabled: boolean;
  onLoadMore: () => void;
  rootMargin?: string;
}): RefObject<HTMLDivElement | null> {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!enabled || !sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) onLoadMoreRef.current();
      },
      { root: rootRef?.current ?? null, rootMargin },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [enabled, rootRef, rootMargin]);

  return sentinelRef;
}
