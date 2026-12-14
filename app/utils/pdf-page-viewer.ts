export type PdfPageUrls = {
  sizesUrl: string;
  pageUrl: (page: number, scale: number) => string;
  textUrl: (page: number) => string;
};

const MAX_RENDER_SCALE = 3;

export function renderScale(devicePixelRatio: number, zoom: number): number {
  const wanted = Math.ceil((devicePixelRatio || 1) * zoom - 1e-6);
  return Math.min(MAX_RENDER_SCALE, Math.max(1, wanted));
}

export function pageAtOffset(pageTops: readonly number[], offset: number): number {
  let found = 0;
  pageTops.forEach((top, index) => {
    if (top <= offset) found = index;
  });
  return found + 1;
}

function pdfUrls(base: string): PdfPageUrls {
  return {
    sizesUrl: `${base}/pages`,
    pageUrl: (page, scale) => `${base}/pages/${page}?scale=${scale}`,
    textUrl: (page) => `${base}/pages/${page}/text`,
  };
}

export function documentPdfUrls(documentId: string): PdfPageUrls {
  const id = encodeURIComponent(documentId);
  return {
    sizesUrl: `/api/document-page-sizes/${id}`,
    pageUrl: (page, scale) => `/api/document-page/${id}/${page}?scale=${scale}`,
    textUrl: (page) => `/api/document-page-text/${id}/${page}`,
  };
}

export function chatAttachmentPdfUrls(chatId: string, attachmentId: string): PdfPageUrls {
  return pdfUrls(
    `/api/chat-attachment-pdf/${encodeURIComponent(chatId)}/${encodeURIComponent(attachmentId)}`,
  );
}

export function runFilePdfUrls(fileId: string): PdfPageUrls {
  return pdfUrls(`/api/workflow-run-file-pdf/${encodeURIComponent(fileId)}`);
}
