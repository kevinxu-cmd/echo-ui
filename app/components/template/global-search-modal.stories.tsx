import { useEffect } from "react";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { createMemoryRouter, RouterProvider } from "react-router";

import {
  emptySearchResponse,
  type SearchFacet,
  type SearchResponse,
  type SearchRow,
  type SearchSourceKey,
  type SearchSourceResult,
} from "~/lib/search-model";
import { GlobalSearchModal } from "./global-search-modal";

/* ------------------------------------------------------------------ */
/* Fixtures                                                             */
/* ------------------------------------------------------------------ */

function row(kind: SearchSourceKey, id: string, over: Partial<SearchRow> = {}): SearchRow {
  return {
    id,
    kind,
    title: id,
    meta: "",
    href: `/${kind}/${id}`,
    glyph: { icon: "", color: null },
    at: Date.now() - 4 * 60_000,
    ...over,
  };
}

function build(
  over: Partial<Record<SearchSourceKey, SearchSourceResult>>,
  q = "renewal",
): SearchResponse {
  const base = emptySearchResponse(q);
  for (const [key, value] of Object.entries(over)) base.sources[key as SearchSourceKey] = value!;
  return base;
}

const CHATS: SearchSourceResult = {
  rows: [
    row("chats", "c1", {
      title: "Q3 renewal risk review",
      meta: "Renewal Risk Analyst",
      glyph: { icon: "Activity", color: "#e0401e" },
    }),
    row("chats", "c2", {
      title: "Churn signals, EMEA renewals",
      meta: "Renewal Risk Analyst",
      at: Date.now() - 26 * 3_600_000,
      glyph: { icon: "Activity", color: "#e0401e" },
    }),
    row("chats", "c3", {
      title: "Renewal ticket backlog, Fabrikam",
      meta: "Support Triage",
      at: Date.now() - 3 * 86_400_000,
      glyph: { icon: "Headset", color: "#3b76f6" },
    }),
  ],
  total: 6,
  state: "ok",
};

const RUNS: SearchSourceResult = {
  rows: [
    row("runs", "r1", {
      title: "Renewal risk sweep · run 4810",
      status: "succeeded",
      glyph: { icon: "Play", color: null },
      at: Date.now() - 12 * 60_000,
    }),
    row("runs", "r2", {
      title: "Renewal risk sweep · run 4801",
      status: "failed",
      glyph: { icon: "Play", color: null },
      at: Date.now() - 90 * 60_000,
    }),
    row("runs", "r3", {
      title: "Churn signal watch · run 4812",
      status: "running",
      glyph: { icon: "Play", color: null },
      at: Date.now() - 2 * 60_000,
    }),
  ],
  total: 31,
  state: "ok",
};

const AGENTS: SearchSourceResult = {
  rows: [
    row("agents", "a1", {
      title: "Renewal Risk Analyst",
      meta: "1,284 runs · you",
      glyph: { icon: "Activity", color: "#e0401e" },
    }),
    row("agents", "a2", {
      title: "Exec Digest",
      meta: "156 runs · Priya N",
      glyph: { icon: "Brain", color: "#e55076" },
    }),
  ],
  total: 2,
  state: "ok",
};

const WORKFLOWS: SearchSourceResult = {
  rows: [
    row("workflows", "w1", {
      title: "Renewal risk sweep",
      meta: "6 nodes · Weekdays 7:00 AM",
      glyph: { icon: "Workflow", color: null },
    }),
    row("workflows", "w2", {
      title: "Churn signal watch",
      meta: "5 nodes · Hourly",
      glyph: { icon: "Workflow", color: null },
    }),
  ],
  total: 2,
  state: "ok",
};

const DOCUMENTS: SearchSourceResult = {
  rows: [
    row("documents", "d1", {
      title: "MSA 2026 - Fabrikam.pdf",
      meta: "Legal · 12 pages",
      glyph: { icon: "FileText", color: null },
    }),
  ],
  total: 1,
  state: "ok",
};

const FULL = build({
  chats: CHATS,
  runs: RUNS,
  agents: AGENTS,
  workflows: WORKFLOWS,
  documents: DOCUMENTS,
});

/* ------------------------------------------------------------------ */
/* Harness                                                              */
/* ------------------------------------------------------------------ */

/**
 * The overlay's only data source is `GET /api/search`, and its query text and
 * sort are internal state, so a story drives all three from the outside: one
 * module-level fetch stub, plus a mount-time nudge that types into the input
 * and, where a story needs it, picks Most recent from the sort menu.
 *
 * `null` as the body means the request never settles, which is the Loading
 * state.
 */
let currentBody: SearchResponse | null = FULL;

if (typeof window !== "undefined") {
  const original = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).startsWith("/api/search")) return original(input as RequestInfo, init);
    if (currentBody == null) return new Promise<Response>(() => {});
    return Promise.resolve(Response.json(currentBody));
  }) as typeof window.fetch;
}

type HarnessProps = {
  body: SearchResponse | null;
  query?: string;
  initialFacet?: SearchFacet;
  pickRecent?: boolean;
};

function Harness({ body, query = "", initialFacet = "all", pickRecent = false }: HarnessProps) {
  currentBody = body;

  useEffect(() => {
    if (!query) return;
    const input = document.querySelector<HTMLInputElement>("[role='combobox']");
    if (!input) return;
    // React tracks the input's value on the node, so a plain assignment is
    // swallowed; going through the prototype setter is what makes the change
    // event real.
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, query);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, [query]);

  useEffect(() => {
    if (!pickRecent) return;
    const outer = window.setTimeout(() => {
      document.querySelector<HTMLElement>("[aria-label='Sort results']")?.click();
      window.setTimeout(() => {
        Array.from(document.querySelectorAll<HTMLElement>("[role='menuitemradio']"))
          .find((item) => item.textContent?.includes("Most recent"))
          ?.click();
      }, 80);
    }, 400);
    return () => window.clearTimeout(outer);
  }, [pickRecent]);

  return <GlobalSearchModal open onClose={() => {}} initialFacet={initialFacet} />;
}

// The modal navigates on pick (useNavigate) and reads the root loader's pins,
// so it needs a data router with a "root" route like the app gives it.
const withRouter: Decorator = (Story) => {
  const router = createMemoryRouter([{ id: "root", path: "*", element: <Story /> }]);
  return <RouterProvider router={router} />;
};

const meta = {
  title: "Features/Template/GlobalSearchModal",
  component: Harness,
  decorators: [withRouter],
  // These stories mount their own router.
  parameters: { layout: "fullscreen", router: false },
  args: { body: FULL, query: "renewal" },
} satisfies Meta<typeof Harness>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Opened with nothing typed: the mixed list of everything the caller can see. */
export const ZeroQuery: Story = {
  args: { query: "", body: build({ chats: { ...CHATS, total: 3 } }, "") },
};

/** The All view: every source that returned, capped at five rows a section. */
export const AllFacets: Story = {};

/** Opened from the Chat page's "See all chats": the field carries a Chats
 *  chip, whose icon becomes an X on hover, and the placeholder says what is
 *  being searched. */
export const ScopedFromPage: Story = {
  args: { query: "", initialFacet: "chats", body: build({ chats: { ...CHATS, total: 3 } }, "") },
};

/** One facet selected, capped at 25 rows, with no see-all row. Opened on the
 *  facet, so it carries that facet's chip too. */
export const SingleFacet: Story = {
  args: { initialFacet: "workflows", body: build({ workflows: WORKFLOWS }) },
};

/** A request in flight: the body dims, the previous rows stay, no spinner. */
export const Loading: Story = {
  args: { body: null },
};

/** Nothing matched anywhere, and the rail still shows every count at zero. */
export const NoResults: Story = {
  args: { body: build({}) },
};

/** One dead source: a `-` count on its chip and a notice row in its section. */
export const SourceUnavailable: Story = {
  args: {
    body: build({
      chats: CHATS,
      documents: { rows: [], total: null, state: "unavailable" },
    }),
  },
};

/** The Workflow runs facet. */
export const RunsFacet: Story = {
  args: { initialFacet: "runs", body: build({ runs: RUNS }) },
};

/** Most recent: one unheaded list across every source, newest first. */
export const MostRecent: Story = {
  args: { pickRecent: true },
};
