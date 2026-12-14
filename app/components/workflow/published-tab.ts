/**
 * Published-view page tab, carried in the URL so "look at this workflow's runs"
 * is a shareable link (`?tab=runs`) - the precedent set by `editor-mode.ts`.
 * Overview is the canonical paramless URL.
 */

export type WorkflowPublishedTab = "overview" | "graph" | "runs";

export const WORKFLOW_PUBLISHED_TAB_PARAM = "tab";

/** Run opened in the Runs page's trace view - same param name Run mode uses. */
export const WORKFLOW_PUBLISHED_RUN_PARAM = "run";

const WORKFLOW_PUBLISHED_TABS: readonly WorkflowPublishedTab[] = ["overview", "graph", "runs"];

/** The Graph page was called "How it works" until it was renamed; links to it
 *  are already out in the world, so the old value still resolves. */
const WORKFLOW_PUBLISHED_TAB_ALIASES: Readonly<Record<string, WorkflowPublishedTab>> = {
  "how-it-works": "graph",
};

/** Unknown, malformed, or absent values all resolve to the canonical "overview". */
export function parseWorkflowPublishedTab(searchParams: URLSearchParams): WorkflowPublishedTab {
  const raw = searchParams.get(WORKFLOW_PUBLISHED_TAB_PARAM);
  if (raw == null) return "overview";
  return (
    WORKFLOW_PUBLISHED_TABS.find((tab) => tab === raw) ??
    WORKFLOW_PUBLISHED_TAB_ALIASES[raw] ??
    "overview"
  );
}

/**
 * The tab actually rendered, which is not always the one the URL asks for.
 *
 * A community workflow is somebody else's build: the server refuses to run it or
 * test a node of it, so the Runs tab is not offered and a `?tab=runs` link to one
 * lands on Overview rather than on a tab that is not there. Runs carry no
 * visibility of their own - the right to see them comes from the right to read the
 * workflow - so every org workflow keeps its Runs tab whatever the viewer's role.
 */
export function resolveWorkflowPublishedTab(
  searchParams: URLSearchParams,
  { isCommunity }: { isCommunity: boolean },
): WorkflowPublishedTab {
  const requested = parseWorkflowPublishedTab(searchParams);
  return isCommunity && requested === "runs" ? "overview" : requested;
}
