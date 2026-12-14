/**
 * Page nav for the published workflow view: a faithful copy of the agent
 * builder's `AgentStepNav` pill row (numbered badge, filled-primary active,
 * outlined inactive, same radii/spacing) so the two surfaces share one nav
 * idiom. Two deliberate differences: each label carries a muted sub-value so
 * the nav previews content ("9 nodes", "1,284"), and the active page lives in
 * the URL rather than in state - a published page is shareable.
 */

import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/atoms/button";

import type { WorkflowPublishedTab } from "../published-tab";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export type PublishedPageDef = {
  id: WorkflowPublishedTab;
  label: string;
  /** A short preview shown after the label, such as "what it does" or "9 nodes", or null for none. */
  sub: string | null;
};

/**
 * The page nav of a published workflow: numbered buttons for Overview, Graph,
 * and Runs, each followed by a short preview of what the page holds, such as
 * "9 nodes". It sits directly below the workflow's identity row.
 *
 * It looks like the agent editor's step nav, so the two read as one kind of
 * control. Keep the open page in the URL, as the published page does, so a
 * link to a page opens it.
 */
export function PublishedPageNav({
  pages,
  activeTab,
  onTabChange,
}: {
  /** The pages, in order, each with an id, a label, and an optional preview (`sub`). */
  pages: PublishedPageDef[];
  /** The page open now, which is highlighted. */
  activeTab: WorkflowPublishedTab;
  /** Called with a page's id when the reader clicks it. */
  onTabChange: (tab: WorkflowPublishedTab) => void;
}) {
  const { t } = useTranslation("common");
  return (
    <nav aria-label={t("workflow.workflowPages", "Workflow pages")} className="flex w-full items-stretch gap-1.5">
      {pages.map((page, index) => {
        const isActive = page.id === activeTab;
        const pageNumber = index + 1;

        return (
          <Tooltip key={page.id} label={page.label}>
            <Button
              variant={isActive ? "primary" : "outline"}
              size="md"
              onClick={() => onTabChange(page.id)}
              aria-current={isActive ? "page" : undefined}
              aria-label={t("workflow.published.pageAria", "Page {{number}}: {{label}}", {
                number: pageNumber,
                label: page.label,
              })}
              className={[
                "group relative h-auto min-w-0 flex-1 cursor-pointer justify-start gap-1.5 rounded-full border border-solid p-1.5",
                // Fast color-only transition + subtle press feedback; no movement (clicked often).
                "transition-[background-color,border-color,color] duration-fast ease-standard active:scale-[0.98]",
                isActive
                  ? "border-[var(--text-primary)] hover:bg-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]",
              ].join(" ")}
            >
              <span
                className={[
                  "flex size-[18px] shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums leading-none",
                  isActive
                    ? "bg-[var(--text-inverse)]/20 text-[var(--text-inverse)]"
                    : "bg-[var(--bg-tertiary)] text-[var(--text-secondary)] group-hover:bg-[var(--bg-primary)]",
                ].join(" ")}
                aria-hidden
              >
                {pageNumber}
              </span>

              <span className="min-w-0 truncate text-small font-semibold leading-none">
                {page.label}
                {page.sub != null ? (
                  <span
                    className={`ml-1 text-caption font-medium tabular-nums ${
                      isActive ? "text-[var(--text-inverse)]/75" : "text-[var(--text-muted)]"
                    }`}
                  >
                    {page.sub}
                  </span>
                ) : null}
              </span>
            </Button>
          </Tooltip>
        );
      })}
    </nav>
  );
}
