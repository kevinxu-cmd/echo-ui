export function documentImageSrc(documentId: string, imageId: string): string {
  return `/api/document-image/${encodeURIComponent(documentId)}/${encodeURIComponent(imageId)}`;
}

export type DocumentImageReviewItem = {
  kind: "uncertain" | "unreadable" | "mismatch";
  text: string;
  note: string;
  box?: [number, number, number, number] | null;
  ocr?: string | null;
};

export type DocumentPagePassage = {
  image_id: string;
  start: number;
  end: number;
  kind: string;
  text_source: "ocr" | "llm" | "user";
  needs_review: boolean;
  box: [number, number, number, number];
};

export type DocumentPageText = {
  page: number;
  width: number | null;
  height: number | null;
  text: string;
  passages: DocumentPagePassage[];
  reread_options: { mode: "hybrid" | "llm"; image_count: number }[];
  content_version: number;
};

export type DocumentPageList = {
  available: boolean;
  can_edit: boolean;
  content_version: number;
  pages: DocumentPageText[];
};

export type DocumentImageList = {
  can_edit: boolean;
  content_version: number;
  reingest_pending: "ocr" | "hybrid" | "llm" | null;
  items: DocumentImage[];
};

export type DocumentImageTextBox = {
  text: string;
  box: [number, number, number, number];
  score: number;
};

export type DocumentImage = {
  id: string;
  page: number;
  kind: string;
  bbox: [number, number, number, number];
  text: string;
  editable: boolean;
  text_source: "ocr" | "llm" | "user";
  ocr_confidence: number | null;
  ocr_text: string | null;
  llm_model: string | null;
  needs_review: boolean;
  review_items: DocumentImageReviewItem[];
  reviewed_at: string | null;
  text_boxes?: DocumentImageTextBox[];
  content_version: number;
};

export type SheetColumnType = "BIGINT" | "DOUBLE" | "BOOLEAN" | "DATE" | "TIMESTAMP" | "VARCHAR";

export type SheetValue = string | number | boolean | null;

export type DocumentSheet = {
  number: number;
  name: string;
  block: number;
  header_row: number | null;
  encoding: string | null;
  columns: {
    name: string;
    type: SheetColumnType;
    filled_down?: boolean;
    derived?: boolean;
    derived_from?: string | null;
  }[];
  row_count: number;
  version: number;
  skipped_reason: string | null;
};

export type DocumentSheetList = {
  can_edit: boolean;
  content_version: number;
  sheets: DocumentSheet[];
};

export type DocumentSheetRows = {
  number: number;
  version: number;
  columns: DocumentSheet["columns"];
  offset: number;
  total: number;
  row_ids: number[];
  rows: SheetValue[][];
  styles?: Record<string, SheetCellStyle>[];
  notes?: string[];
};

export type SheetCellStyle = { color?: string; fill?: string; bold?: boolean; strike?: boolean };

export type SheetImageStyle = SheetCellStyle & {
  italic?: boolean;
  align?: "left" | "center" | "right" | "justify";
  valign?: "top" | "center";
  wrap?: boolean;
  size?: number;
  format?: string;
  border_top?: string;
  border_right?: string;
  border_bottom?: string;
  border_left?: string;
};

export type SheetRegion = {
  number: number;
  name: string;
  table_name: string | null;
  header: [number, number] | null;
  data: [number, number] | null;
  cols: [number, number];
  columns: DocumentSheet["columns"];
  source_columns: Record<string, number>;
  row_map: [number, number, number][];
};

export type DocumentSheetImage = {
  number: number;
  name: string;
  available: boolean;
  skipped_reason: string | null;
  rows: number;
  cols: number;
  default_width: number;
  default_height: number;
  widths: Record<string, number>;
  heights: Record<string, number>;
  hidden_rows: number[];
  hidden_cols: number[];
  freeze: [number, number] | null;
  merges: [number, number, number, number][];
  styles: SheetImageStyle[];
  start: number;
  cells: [number, number, string, number][];
  matches: [number, number][];
  tables: SheetRegion[];
};
