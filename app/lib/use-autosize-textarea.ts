import { useCallback, useLayoutEffect, useRef } from "react";

/**
 * Auto-growing textarea.
 *
 * Grows a <textarea> with its content from a single row up to `maxRows`, then
 * caps the height and scrolls internally. Pass the same controlled `value` you
 * bind to the textarea so the height recomputes on every edit — including
 * programmatic resets to "" (e.g. after a message is sent).
 *
 * Usage:
 *   const composer = useAutosizeTextarea(input, 17);
 *   <textarea ref={composer.ref} rows={1} value={input}
 *     onChange={(e) => setInput(e.target.value)} />
 */
export function useAutosizeTextarea(value: string, maxRows: number): {
  ref: (node: HTMLTextAreaElement | null) => void;
} {
  const nodeRef = useRef<HTMLTextAreaElement | null>(null);

  const resize = useCallback(() => {
    const el = nodeRef.current;
    if (!el) return;
    const style = window.getComputedStyle(el);
    const lineHeight =
      parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5;
    const paddingY =
      parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const borderY =
      parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
    const borderBox = style.boxSizing === "border-box";

    // Collapse first so the box can shrink as well as grow, then measure the
    // natural content height (scrollHeight always includes padding, never border).
    el.style.height = "auto";
    const contentHeight = el.scrollHeight - paddingY;
    const maxContentHeight = lineHeight * maxRows;
    const cappedContent = Math.min(contentHeight, maxContentHeight);
    el.style.height = `${cappedContent + (borderBox ? paddingY + borderY : 0)}px`;
    el.style.overflowY = contentHeight > maxContentHeight ? "auto" : "hidden";
  }, [maxRows]);

  // Recompute on every value change (typing, paste, reset-to-empty).
  useLayoutEffect(() => {
    resize();
  }, [value, resize]);

  const ref = useCallback(
    (node: HTMLTextAreaElement | null) => {
      nodeRef.current = node;
      if (!node) return;
      resize();
      // Width changes (sidebar collapse, viewport resize) change wrapping and
      // thus the needed height. React only to width — our own height writes
      // would otherwise retrigger the observer in a loop.
      let lastWidth = node.clientWidth;
      const observer = new ResizeObserver(() => {
        if (node.clientWidth === lastWidth) return;
        lastWidth = node.clientWidth;
        resize();
      });
      observer.observe(node);

      // React 19 ref-cleanup: runs on unmount / ref change.
      return () => observer.disconnect();
    },
    [resize],
  );

  return { ref };
}
