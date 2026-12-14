/**
 * Client-only PDF.js helpers for rendering the first page of a PDF to a JPEG data URL.
 * Loaded dynamically so SSR never touches the worker or canvas APIs.
 */

import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// Vite emits each Adobe CMap as its own hashed asset, fetched only when a PDF
// uses a non-embedded CJK font; without them that text renders blank.
const CMAP_DIR = "/node_modules/pdfjs-dist/cmaps/";
const CMAP_URLS = import.meta.glob("/node_modules/pdfjs-dist/cmaps/*.bcmap", {
  query: "?url&no-inline",
  import: "default",
  eager: true,
}) as Record<string, string>;

export function bundledCMapUrl(name: string): string | undefined {
  return CMAP_URLS[`${CMAP_DIR}${name}.bcmap`];
}

/** pdf.js CMap loader that resolves names to the bundled assets above. */
class BundledCMapReaderFactory {
  async fetch({ name }: { name: string }) {
    const url = bundledCMapUrl(name);
    if (!url) throw new Error(`Unknown CMap: ${name}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`CMap ${name} failed to load (${response.status}).`);
    return { cMapData: new Uint8Array(await response.arrayBuffer()), isCompressed: true };
  }
}

let workerReady: Promise<void> | null = null;

function ensurePdfWorker(): Promise<void> {
  if (typeof document === "undefined") {
    return Promise.reject(new Error("PDF.js is only available in the browser."));
  }
  if (!workerReady) {
    workerReady = (async () => {
      const { GlobalWorkerOptions } = await import("pdfjs-dist");
      GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    })();
  }
  return workerReady;
}

function thumbCacheKey(previewUrl: string, targetWidth: number): string {
  const bucket = Math.max(120, Math.round(targetWidth / 40) * 40);
  return `${previewUrl}@${bucket}`;
}

const thumbCache = new Map<string, Promise<string>>();

/** Render page 1 of a PDF buffer to a JPEG data URL sized for grid thumbnails. */
export async function renderPdfFirstPageDataUrl(
  data: ArrayBuffer,
  targetWidth: number,
): Promise<string> {
  await ensurePdfWorker();
  const { getDocument } = await import("pdfjs-dist");
  const width = Math.max(120, Math.round(targetWidth / 40) * 40);
  const loadingTask = getDocument({ data: data.slice(0), CMapReaderFactory: BundledCMapReaderFactory });
  const pdf = await loadingTask.promise;

  try {
    const page = await pdf.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = width / baseViewport.width;
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas is not supported.");
    }

    await page.render({ canvasContext: context, viewport }).promise;
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    await pdf.destroy();
  }
}

/** Fetch a same-origin preview PDF and return a cached first-page thumbnail. */
export async function fetchPdfThumbDataUrl(
  previewUrl: string,
  targetWidth: number,
): Promise<string> {
  const key = thumbCacheKey(previewUrl, targetWidth);
  const cached = thumbCache.get(key);
  if (cached) return cached;

  const task = (async () => {
    const response = await fetch(previewUrl, { credentials: "include" });
    if (!response.ok) {
      throw new Error(`Preview unavailable (${response.status}).`);
    }
    const data = await response.arrayBuffer();
    return renderPdfFirstPageDataUrl(data, targetWidth);
  })();

  thumbCache.set(key, task);
  try {
    return await task;
  } catch (error) {
    thumbCache.delete(key);
    throw error;
  }
}
