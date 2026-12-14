import type { MessageCitation, MessageCitationImage } from "~/types/message";

export type PlacedCitationImage = MessageCitationImage & { filename: string };

type CitationImageBlock = { text: string; images: PlacedCitationImage[] };

export function citationImagesFromRaw(raw: unknown): MessageCitationImage[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const images = raw
    .filter(
      (item): item is Record<string, unknown> =>
        item != null && typeof item === "object" && Boolean(item.image_id && item.document_id),
    )
    .map((item) => ({
      imageId: String(item.image_id),
      documentId: String(item.document_id),
      page: Number(item.page) || 1,
      kind: String(item.kind ?? ""),
      ...(typeof item.marker === "number" ? { marker: item.marker } : {}),
      ...(typeof item.x0 === "number" &&
      typeof item.y0 === "number" &&
      typeof item.x1 === "number" &&
      typeof item.y1 === "number"
        ? { x0: item.x0, y0: item.y0, x1: item.x1, y1: item.y1 }
        : {}),
    }));
  return images.length ? images : undefined;
}

function citationFilename(citation: MessageCitation): string {
  return citation.documentName ?? citation.filename ?? "Document";
}

const IMAGE_MARKER_RE = /\[img:([0-9]+)\][ \t]*\n?/g;
const PARTIAL_IMAGE_MARKER_RE = /\[(?:i(?:m(?:g(?::[0-9]*)?)?)?)?$/;

export function splitImageMarkers(
  content: string,
  citations: readonly MessageCitation[] | undefined,
): CitationImageBlock[] {
  const byMarker = new Map<number, PlacedCitationImage>();
  for (const citation of citations ?? []) {
    for (const image of citation.images ?? []) {
      if (image.marker != null) byMarker.set(image.marker, { ...image, filename: citationFilename(citation) });
    }
  }
  const text = content.replace(PARTIAL_IMAGE_MARKER_RE, "");
  const blocks: CitationImageBlock[] = [];
  let cursor = 0;
  for (const match of text.matchAll(IMAGE_MARKER_RE)) {
    const image = byMarker.get(Number(match[1]));
    const before = text.slice(cursor, match.index);
    cursor = match.index + match[0].length;
    blocks.push({ text: before, images: image ? [image] : [] });
  }
  blocks.push({ text: text.slice(cursor), images: [] });
  return blocks;
}
