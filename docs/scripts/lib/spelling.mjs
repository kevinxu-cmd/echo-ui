// Sentence case lowercases every word after the first, except acronyms and
// proper nouns, which keep their own spelling: "API keys panel", not "Api keys
// panel", and "KPI row", not "Kpi row". Page titles (from file names) and
// example headings (from story export names) both follow it.
const SPELLING = new Map(
  Object.entries({
    ai: "AI",
    api: "API",
    csv: "CSV",
    html: "HTML",
    id: "ID",
    io: "I/O",
    json: "JSON",
    kpi: "KPI",
    mcp: "MCP",
    oauth: "OAuth",
    pdf: "PDF",
    rag: "RAG",
    sso: "SSO",
    ui: "UI",
    url: "URL",
    echo: "Echo",
    google: "Google",
  }),
);

/** A whole word's own spelling when it is an acronym or a proper noun, else null. */
export const ownSpelling = (word) => SPELLING.get(word.toLowerCase()) ?? null;
