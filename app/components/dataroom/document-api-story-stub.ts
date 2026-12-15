// Stands in for the document API in the dataroom stories: page text and images, the PDF
// viewer's page sizes, spreadsheets and their table rules, and SQL knowledge.
import type { DocumentSheetImage, DocumentSheetList, DocumentSheetRows } from "~/lib/document-images";
import type { TableRules } from "./table-rules";

const PAGE_TEXT =
  "Master services agreement\n\n1. Term. This agreement starts on the effective date and runs for twelve months.\n\n2. Fees. Fees are invoiced monthly in arrears and are due within thirty days.";

const svgSrc = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

// Pictures of white paper pages (content, not UI colour) for the page and image endpoints,
// which Storybook does not serve. The image's words sit under ImageReview's two marker boxes.
const PAGE_SCAN = svgSrc(
  `<svg xmlns="http://www.w3.org/2000/svg" width="612" height="792" viewBox="0 0 612 792" font-family="serif" font-size="12">
    <rect width="612" height="792" fill="white"/>
    <text x="72" y="96" font-size="18">Master services agreement</text>
    <text x="72" y="136">1. Term. This agreement starts on the effective date and runs for twelve months.</text>
    <text x="72" y="168">2. Fees. Fees are invoiced monthly in arrears and are due within thirty days.</text>
  </svg>`,
);
const IMAGE_SCAN = svgSrc(
  `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1040" viewBox="0 0 800 1040" font-family="monospace" font-size="34">
    <rect width="800" height="1040" fill="white"/>
    <text x="304" y="106" text-anchor="end">Order: 812-</text>
    <text x="304" y="106" textLength="176">44120937</text>
    <text x="20" y="153" textLength="344">Ship to: Northwind,</text>
    <text x="384" y="153" textLength="112">Pier 4</text>
  </svg>`,
);

const SHEET_COLUMNS = [
  { name: "port", type: "VARCHAR" as const },
  { name: "20ft", type: "BIGINT" as const },
  { name: "40ft", type: "BIGINT" as const },
];

/** A freight rate sheet: a title row, a header, and four ports. */
export const STORY_SHEET_LIST: DocumentSheetList = {
  can_edit: true,
  content_version: 1,
  sheets: [
    { number: 1, name: "Australia", block: 1, header_row: 3, encoding: null, columns: SHEET_COLUMNS, row_count: 4, version: 1, skipped_reason: null },
    { number: 2, name: "Notes", block: 1, header_row: null, encoding: null, columns: [], row_count: 0, version: 1, skipped_reason: "empty" },
  ],
};

const PORTS: [string, number, number][] = [
  ["SYDNEY", 2450, 3900],
  ["MELBOURNE", 2380, 3820],
  ["BRISBANE", 2510, 4010],
  ["PERTH", 1200, 2150],
];

const SHEET_IMAGE: DocumentSheetImage = {
  number: 1,
  name: "Australia",
  available: true,
  skipped_reason: null,
  rows: 3 + PORTS.length,
  cols: 3,
  default_width: 64,
  default_height: 20,
  widths: { "1": 120, "2": 80, "3": 80 },
  heights: {},
  hidden_rows: [],
  hidden_cols: [],
  freeze: null,
  merges: [[1, 1, 1, 3]],
  styles: [{}, { bold: true }, { color: "ffffff", fill: "e8743b" }],
  start: 1,
  cells: [
    [1, 1, "Ocean freight to Australia, USD", 1],
    [3, 1, "port", 2],
    [3, 2, "20ft", 2],
    [3, 3, "40ft", 2],
    ...PORTS.flatMap(([port, a, b], i): [number, number, string, number][] => [
      [4 + i, 1, port, 0],
      [4 + i, 2, String(a), 0],
      [4 + i, 3, String(b), 0],
    ]),
  ],
  matches: [],
  tables: [
    {
      number: 1,
      name: "Australia",
      table_name: "ds_1_au",
      header: [3, 3],
      data: [4, 3 + PORTS.length],
      cols: [1, 3],
      columns: SHEET_COLUMNS,
      source_columns: { port: 1, "20ft": 2, "40ft": 3 },
      row_map: PORTS.map((_, i): [number, number, number] => [i + 1, 4 + i, 1]),
    },
  ],
};

const SHEET_ROWS: DocumentSheetRows = {
  number: 1,
  version: 1,
  columns: SHEET_COLUMNS,
  offset: 0,
  total: PORTS.length,
  row_ids: PORTS.map((_, i) => i + 1),
  rows: PORTS,
};

const TABLE_RULES: TableRules = {
  table_name: "ds_1_au",
  can_edit: true,
  style_rules: [{ font: "white", columns: ["20ft"], meaning: "Rates in white text are not offered this quarter", use: "exclude" }],
  note_rules: [],
  columns: [
    { name: "port", type: "VARCHAR", meaning: "Destination port", unit: null, fill: "group", group_date: null, has_fonts: false },
    { name: "20ft", type: "BIGINT", meaning: "Rate for a 20-foot container", unit: "USD", fill: null, group_date: null, has_fonts: true },
    { name: "40ft", type: "BIGINT", meaning: "Rate for a 40-foot container", unit: "USD", fill: null, group_date: null, has_fonts: false },
  ],
  edited: [],
};

const VERIFIED_QUERIES = [
  {
    id: "q1",
    question: "What does a 40ft container to Perth cost?",
    sql: 'SELECT "40ft" FROM ds_1_au WHERE port = \'PERTH\'',
    tables: [{ table_id: "t1", name: "Australia", version: 1 }],
    source: "chat",
    created_by: "Dana Reyes",
    created_at: "2026-09-02T10:00:00Z",
    can_delete: true,
  },
  {
    id: "q2",
    question: "Which port is cheapest for a 20ft container?",
    sql: 'SELECT port FROM ds_1_au ORDER BY "20ft" LIMIT 1',
    tables: [{ table_id: "t1", name: "Australia", version: 1 }],
    source: "workflow_run",
    created_by: null,
    created_at: "2026-09-05T14:30:00Z",
    can_delete: false,
  },
];

function sheetsAnswer(url: URL): Response {
  if (url.searchParams.has("image")) return Response.json(SHEET_IMAGE);
  if (url.searchParams.has("rules")) return Response.json(TABLE_RULES);
  if (url.searchParams.has("sheet")) return Response.json(SHEET_ROWS);
  return Response.json(STORY_SHEET_LIST);
}

let documentApiStubbed = false;

/**
 * Stands in for the dataroom API: reads succeed, every save fails, so a story
 * can show the save error without a backend, and the page and image endpoints
 * answer with a picture. Any other request passes through, so a story opened
 * after this one in the same preview is unaffected.
 */
export function stubDocumentApi() {
  if (documentApiStubbed) return;
  documentApiStubbed = true;
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith("/api/sql-knowledge")) return Response.json({ ok: true, verifiedQueries: VERIFIED_QUERIES });
    if (!/\/api\/document-(pages|images|page-sizes|page-text|sheets)\//.test(url)) return realFetch(input, init);
    if (init?.method === "PATCH") return new Response("{}", { status: 500 });
    if (url.includes("/api/document-page-sizes/")) {
      return Response.json({ pages: [{ width: 612, height: 792 }] });
    }
    if (url.includes("/api/document-page-text/")) return Response.json({ width: 612, height: 792, words: [] });
    if (url.includes("/api/document-sheets/")) return sheetsAnswer(new URL(url, window.location.origin));
    if (url.includes("/api/document-pages/")) {
      return Response.json({
        available: true,
        can_edit: true,
        pages: [{ page: 1, width: 612, height: 792, text: PAGE_TEXT, passages: [], reread_options: [] }],
      });
    }
    return Response.json({ can_edit: true, reingest_pending: null, items: [] });
  };
  // React sets an <img>'s src twice, through setAttribute and then the src property (so onLoad
  // fires for a cached image), so the two image endpoints are swapped in both places.
  const scanFor = (src: string) =>
    src.startsWith("/api/document-page/") ? PAGE_SCAN : src.startsWith("/api/document-image/") ? IMAGE_SCAN : src;
  const realSetAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function setAttribute(this: Element, name: string, value: string) {
    const swapped = this instanceof HTMLImageElement && name === "src" ? scanFor(String(value)) : value;
    return realSetAttribute.call(this, name, swapped);
  };
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!;
  Object.defineProperty(HTMLImageElement.prototype, "src", {
    ...src,
    set(this: HTMLImageElement, value: string) {
      src.set!.call(this, scanFor(String(value)));
    },
  });
}
