export type MessageCitationImage = {
  imageId: string;
  documentId: string;
  page: number;
  kind: string;
  x0?: number;
  y0?: number;
  x1?: number;
  y1?: number;
  marker?: number;
};

export type MessageCitationSpan = {
  markIndex: number;
  n: number;
  documentId: string;
  chunkId: string;
  quote: string;
  docStart: number;
  docEnd: number;
  page: number | null;
};
export type MessageCitation = {
  chunkId?: string;
  documentId?: string;
  sourceType?: "rag" | "attachment" | "sql";
  attachmentId?: string;
  filename?: string;
  excerpt?: string;
  chunkContent?: string;
  documentName?: string;
  chunkIndex?: number;
  sourceUrl?: string;
  sql?: string;
  sheet?: number;
  highlightCells?: [number, string][];
  rowSpan?: { page: number; start: number; end: number };
  images?: MessageCitationImage[];
  spans?: MessageCitationSpan[];
};

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  _creationTime: number;
  pruned: boolean;
  citations?: MessageCitation[];
  reasoning?: string;
}
