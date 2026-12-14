/**
 * "Needs you" (design ai/FE/home-console-rail-design.md §4.1): the attention
 * queue as one-line rows. A row opens the review panel (or its page); a wait
 * one click can safely finish - approve, upload, download, retry - also gets
 * a quick action button. Always rendered; with no rows it shows a ghost row
 * saying what would land here, and when the queue failed to load it says so
 * instead.
 */
import { ArrowRight, Check, Download, RotateCcw, Upload } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";

import {
  ATTENTION_VISIBLE_ROWS,
  attentionChip,
  attentionPhrase,
  canActOnRun,
  opensReviewPanel,
  quickAction,
  type AttentionRow,
  type QuickAction,
} from "~/components/home/home-core";
import { approveWithUndo, rowDecided, sendDecision } from "~/components/home/home-decisions";
import { CONSOLE_CARD_CLASS, CONSOLE_HEADING_CLASS } from "~/components/home/home-console-styles";
import type { RunPreview } from "~/components/home/run-preview-core";
import { waitingFileOf } from "~/components/workflow/run/run-overview-panel";
import { formatRunTimestamp } from "~/components/workflow/workflow-overview-logic";
import { Button } from "~/components/ui/atoms/button";
import { Card } from "~/components/ui/molecules/card";
import { useTimeZone } from "~/hooks/use-time-zone";
import { runsHref } from "~/lib/chat-routes";
import { tr } from "~/lib/tr";
import { cn } from "~/utils/cn";

export type HomeNeedsYouProps = {
  rows: AttentionRow[];
  /** The attention queue failed to load: "unknown", never "nothing". */
  unavailable?: boolean;
  now: number;
  /** The row the review panel is showing, if any. */
  selectedRowId: string | null;
  onReview: (rowId: string) => void;
  /** A row's quick Approve started; returns what its Undo should do besides bringing the row back. */
  onApprove?: (rowId: string) => (() => void) | undefined;
  /** Quick actions are offered only to whoever can act on the run. */
  viewerId?: string | null;
  /** Run previews by run id: a download's file and the step names the run toast shows. */
  previews?: Readonly<Record<string, RunPreview>>;
};

const QUICK_ICON: Record<QuickAction, ReactNode> = {
  approve: <Check className="size-3.5" strokeWidth={2} aria-hidden />,
  upload: <Upload className="size-3.5" strokeWidth={2} aria-hidden />,
  download: <Download className="size-3.5" strokeWidth={2} aria-hidden />,
  retry: <RotateCcw className="size-3.5" strokeWidth={2} aria-hidden />,
};

function quickLabel(action: QuickAction): string {
  switch (action) {
    case "approve":
      return tr("workflow.approve", "Approve");
    case "upload":
      return tr("home.console.needsYou.upload", "Upload");
    case "download":
      return tr("workflow.run.download", "Download");
    case "retry":
      return tr("workflow.run.retry", "Retry");
  }
}

function dotColor(row: AttentionRow): string {
  if (row.kind === "failed") return "var(--accent-red)";
  // A file to add or save is blue, like its review panel section.
  const chip = attentionChip(row);
  if (chip === "upload" || chip === "download") return "var(--accent-blue)";
  if (row.kind === "waiting") return "var(--accent-orange)";
  return "var(--text-muted)";
}

const GHOST_ROW_CLASS =
  "flex h-[52px] items-center gap-3 rounded-[12px] border-[0.5px] border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-4";

/**
 * The row's one control is an overlay over the whole row, the `CardLink`
 * pattern: nothing transformed contains it, so a press anywhere lands on it.
 * The visible Review or Open is plain text on the row, not a second control,
 * so the row has one hover and one focus ring.
 */
const ROW_OVERLAY_CLASS = "absolute inset-0 z-0 rounded-[inherit] focus-visible:outline-none";

export function HomeNeedsYou({
  rows,
  unavailable = false,
  now,
  selectedRowId,
  onReview,
  onApprove,
  viewerId = null,
  previews = {},
}: HomeNeedsYouProps) {
  const timeZone = useTimeZone();
  const location = useLocation();
  const visible = unavailable ? [] : rows.slice(0, ATTENTION_VISIBLE_ROWS);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  const runQuick = async (row: AttentionRow, action: QuickAction) => {
    const preview = row.runId ? previews[row.runId] : undefined;
    const nodeLabels = Object.fromEntries((preview?.graph?.nodes ?? []).map((node) => [node.id, node.label]));
    if (action === "approve") {
      approveWithUndo(row, nodeLabels, onApprove?.(row.id));
      return;
    }
    if (busyRowId != null) return;
    // The file to save is on the run's preview; until it has loaded, the panel can say where it stands.
    const file = action === "download" && preview?.focusStep ? waitingFileOf(preview.focusStep) : null;
    if (action === "download" && file == null) {
      onReview(row.id);
      return;
    }
    setBusyRowId(row.id);
    const outcome = await sendDecision(row, action, { file: file ?? undefined, nodeLabels });
    setBusyRowId(null);
    if (outcome === "sent") rowDecided(row);
  };

  return (
    <section aria-labelledby="home-needs-you-heading" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="home-needs-you-heading" className={CONSOLE_HEADING_CLASS}>
          {tr("home.console.needsYou.heading", "Needs you")}
          {visible.length > 0 ? (
            <span className="text-small font-normal tabular-nums text-[var(--text-muted)]">{rows.length}</span>
          ) : null}
        </h2>
        {rows.length > visible.length ? (
          <Link to={runsHref()} className="text-small text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            {tr("home.console.needsYou.viewAll", "View all")}
          </Link>
        ) : null}
      </div>
      {unavailable ? (
        <div className={GHOST_ROW_CLASS}>
          <span className="min-w-0 truncate text-body text-[var(--text-secondary)]">
            {tr("home.console.needsYou.unavailable", "Couldn't load what needs you.")}
          </span>
          <Link
            to={`${location.pathname}${location.search}`}
            className="shrink-0 text-small font-medium text-[var(--text-primary)] hover:underline"
          >
            {tr("home.console.needsYou.retry", "Try again")}
          </Link>
        </div>
      ) : visible.length === 0 ? (
        <div className={GHOST_ROW_CLASS}>
          <span
            aria-hidden
            className="grid size-[22px] shrink-0 place-items-center rounded-full bg-[var(--bg-primary)] text-[var(--text-muted)] shadow-[0_0_0_0.5px_var(--border-default)]"
          >
            <Check className="size-3" strokeWidth={2.5} />
          </span>
          <span className="text-body font-medium text-[var(--text-primary)]">
            {tr("home.console.needsYou.emptyTitle", "Nothing needs you")}
          </span>
          <span className="min-w-0 truncate text-small text-[var(--text-muted)]">
            {tr("home.console.needsYou.emptyBody", "Approvals and failed runs show up here.")}
          </span>
        </div>
      ) : (
        <Card padding="none" elevation={0} className={CONSOLE_CARD_CLASS}>
          <ul className="divide-y divide-solid divide-[var(--border-subtle)]">
            {visible.map((row) => {
              const phrase = attentionPhrase(row, null);
              const panel = opensReviewPanel(row);
              const selected = row.id === selectedRowId;
              const quick = panel ? quickAction(row, viewerId) : null;
              const review = panel ? tr("home.attention.review", "Review") : tr("home.attention.open", "Open");
              // An agent's inputs need the panel's form, so its row names that instead of a button.
              const action =
                panel && attentionChip(row) === "inputs" && canActOnRun(row, viewerId)
                  ? tr("home.console.needsYou.addInputs", "Add inputs")
                  : review;
              const label = `${quick ? review : action} ${row.title}, ${phrase}`;
              return (
                <li
                  key={row.id}
                  className={cn(
                    "group relative flex h-[52px] items-center gap-3 px-4 transition-colors duration-base ease-out first:rounded-t-[12px] last:rounded-b-[12px] has-[[data-row-control]:focus-visible]:shadow-[var(--shadow-focus)]",
                    // The quick action has its own hover; the row stays still under it.
                    selected
                      ? "bg-[var(--bg-tertiary)]"
                      : "[&:hover:not(:has([data-quick-action]:hover))]:bg-[var(--bg-hover)]",
                  )}
                >
                  {panel ? (
                    <button
                      type="button"
                      data-row-control
                      aria-label={label}
                      aria-expanded={selected}
                      onClick={() => onReview(row.id)}
                      className={ROW_OVERLAY_CLASS}
                    />
                  ) : (
                    <Link to={row.href} data-row-control aria-label={label} className={ROW_OVERLAY_CLASS} />
                  )}
                  <span aria-hidden className="size-[7px] shrink-0 rounded-full" style={{ background: dotColor(row) }} />
                  <span className="shrink-0 truncate text-body font-medium text-[var(--text-primary)] max-w-[40%]">
                    {row.title}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-small text-[var(--text-muted)]">{phrase}</span>
                  <span className="shrink-0 whitespace-nowrap text-small tabular-nums text-[var(--text-muted)]">
                    {row.at != null ? formatRunTimestamp(now, row.at, timeZone) : ""}
                  </span>
                  {/* One width for button and label alike, so timestamps line up down the list. */}
                  <span className="flex min-w-[104px] shrink-0 justify-end">
                    {quick ? (
                      <Button
                        data-quick-action
                        variant="outline"
                        size="xs"
                        leftIcon={QUICK_ICON[quick]}
                        isLoading={busyRowId === row.id}
                        disabled={busyRowId != null && quick !== "approve"}
                        aria-label={`${quickLabel(quick)} ${row.title}`}
                        onClick={() => void runQuick(row, quick)}
                        className="relative z-10 h-7 rounded-[8px] px-[11px]"
                      >
                        {quickLabel(quick)}
                      </Button>
                    ) : (
                      <span
                        aria-hidden
                        className="pointer-events-none flex items-center gap-1 text-small font-medium text-[var(--text-secondary)] transition-colors duration-base ease-out group-hover:text-[var(--text-primary)]"
                      >
                        {action}
                        <ArrowRight
                          className="size-3.5 transition-transform duration-base ease-out group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
                          strokeWidth={2}
                        />
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </section>
  );
}
