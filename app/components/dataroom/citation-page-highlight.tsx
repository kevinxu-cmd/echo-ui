import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "~/components/ui/organisms/toaster";
import { PdfPageViewer, type HighlightBox, type PdfHighlight } from "~/components/dataroom/pdf-page-viewer";
import { documentPdfUrls } from "~/utils/pdf-page-viewer";

export type CitationSpanTarget = {
  page: number;
  start: number;
  end: number;
  boxes?: HighlightBox[];
};

export function CitationPageHighlight({
  documentId,
  span,
  title,
  zoom,
}: {
  documentId: string;
  span: CitationSpanTarget;
  title: string;
  zoom: number;
}) {
  const { t } = useTranslation("common");
  const [highlight, setHighlight] = useState<PdfHighlight | null | undefined>(undefined);
  const urls = useMemo(() => documentPdfUrls(documentId), [documentId]);

  useEffect(() => {
    if (span.boxes) {
      setHighlight({ page: span.page, boxes: span.boxes });
      return;
    }
    const controller = new AbortController();
    setHighlight(undefined);
    fetch(`/api/document-highlight/${encodeURIComponent(documentId)}?start=${span.start}&end=${span.end}`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(res.statusText);
        return res.json() as Promise<PdfHighlight>;
      })
      .then((data) => setHighlight({ page: data.page, boxes: data.boxes }))
      .catch(() => {
        if (controller.signal.aborted) return;
        toast.error(t("dataroom.citationPage.highlightFailed", "Couldn't highlight the cited passage."));
        setHighlight(null);
      });
    return () => controller.abort();
  }, [documentId, span.start, span.end, span.page, span.boxes, t]);

  return (
    <PdfPageViewer
      urls={urls}
      title={title}
      initialPage={span.page}
      highlight={highlight ?? null}
      highlightPending={highlight === undefined}
      zoom={zoom}
    />
  );
}
