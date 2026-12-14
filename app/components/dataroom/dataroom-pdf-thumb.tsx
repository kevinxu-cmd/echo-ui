import { useEffect, useRef, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { fetchPdfThumbDataUrl } from "~/lib/pdfjs-client";

type PdfPageThumbProps = {
  previewUrl: string;
  /** Tailwind classes for the icon fallback (tint background + icon color). */
  fallbackClassName: string;
  className?: string;
};

/**
 * Lazy-loaded first-page snapshot for PDF / Word-preview PDFs in grid thumbnails.
 */
export function PdfPageThumb({ previewUrl, fallbackClassName, className }: PdfPageThumbProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "120px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;

    let cancelled = false;
    setFailed(false);
    setDataUrl(null);

    void (async () => {
      try {
        const width = containerRef.current?.clientWidth ?? 240;
        const url = await fetchPdfThumbDataUrl(previewUrl, width);
        if (!cancelled) setDataUrl(url);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, previewUrl]);

  const frameClass = `relative overflow-hidden bg-[var(--bg-secondary)] ${className ?? ""}`;

  if (dataUrl) {
    return (
      <div ref={containerRef} className={frameClass} aria-hidden>
        <img src={dataUrl} alt="" className="size-full object-cover object-top" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative flex items-center justify-center overflow-hidden ${fallbackClassName} ${className ?? ""}`}
      aria-hidden
    >
      {visible && !failed ? (
        <Loader2 className="size-5 animate-spin opacity-70" strokeWidth={2} />
      ) : (
        <FileText className="size-6 opacity-90" strokeWidth={1.5} />
      )}
    </div>
  );
}
