/**
 * "Action required" zone (design §5.1) - the severe-event zone. Named for what
 * it asks of you rather than for how it feels, because "Needs attention" did
 * not say whether a row was informational or blocking.
 *
 * Its rows are the Priority queue the sidebar bell counts - workflow runs
 * waiting on an approval, runs that failed in the last day, chats in severe
 * drift or hitting refusals - plus agents still preparing their anchor words.
 * One queue behind both surfaces, so Home can never report a different number
 * than the bell. The route renders the zone only when there is at least one
 * row: nothing real, nothing rendered.
 *
 * A workflow row reads as its workflow: name, what it is stuck on, and the
 * workflow's own shape underneath with each node's status. Clicking it opens
 * the review panel rather than deciding blind from the row - the decision
 * needs the input under review in front of it. Every other row is a link.
 */
import {
  CircleAlert,
  Download,
  ImageIcon,
  LoaderCircle,
  MessageSquareWarning,
  PenLine,
  Upload,
  UserCheck,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";

import {
  ATTENTION_CHIP_LABEL,
  ATTENTION_VISIBLE_ROWS,
  attentionChip,
  attentionPhrase,
  opensReviewPanel,
  type AttentionChip,
  type AttentionRow,
} from "~/components/home/home-core";
import type { RunPreview } from "~/components/home/run-preview-core";
import { WorkflowRunGraph } from "~/components/workflow/workflow-run-graph";
import { formatRunTimestamp } from "~/components/workflow/workflow-overview-logic";
import { useTimeZone } from "~/hooks/use-time-zone";
import { tr } from "~/lib/tr";
import { useScrollFade } from "~/lib/use-scroll-fade";
import { cn } from "~/utils/cn";

const CHIP_TONE: Record<AttentionChip, { icon: LucideIcon; dot: string; tint: string; ink: string }> = {
  approval: { icon: UserCheck, dot: "var(--accent-yellow)", tint: "var(--accent-yellow-tint)", ink: "var(--accent-dark-yellow)" },
  inputs: { icon: PenLine, dot: "var(--accent-yellow)", tint: "var(--accent-yellow-tint)", ink: "var(--accent-dark-yellow)" },
  upload: { icon: Upload, dot: "var(--accent-blue)", tint: "var(--accent-blue-tint)", ink: "var(--accent-blue)" },
  download: { icon: Download, dot: "var(--accent-blue)", tint: "var(--accent-blue-tint)", ink: "var(--accent-blue)" },
  failed: { icon: CircleAlert, dot: "var(--accent-red)", tint: "var(--accent-red-tint)", ink: "var(--accent-red)" },
  drift: { icon: Waves, dot: "var(--accent-purple)", tint: "var(--accent-purple-tint)", ink: "var(--accent-dark-purple)" },
  refusal: { icon: MessageSquareWarning, dot: "var(--accent-blue)", tint: "var(--accent-blue-tint)", ink: "var(--accent-blue)" },
  imageReview: { icon: ImageIcon, dot: "var(--accent-orange)", tint: "var(--accent-orange-tint)", ink: "var(--accent-dark-yellow)" },
  preparing: { icon: LoaderCircle, dot: "var(--text-muted)", tint: "var(--bg-tertiary)", ink: "var(--text-secondary)" },
};

type Filter = "all" | "waiting" | "failed";

/** Tall enough for six rows that carry a workflow strip; the list scrolls past that. */
const LIST_MAX_HEIGHT_PX = ATTENTION_VISIBLE_ROWS * 80;

export type HomeAttentionListProps = {
  rows: AttentionRow[];
  now: number;
  previews: Record<string, RunPreview>;
  /** The row the review panel is showing, if any. */
  selectedRowId: string | null;
  onOpen: (row: AttentionRow) => void;
};

export function HomeAttentionList({ rows, now, previews, selectedRowId, onOpen }: HomeAttentionListProps) {
  const fade = useScrollFade<HTMLUListElement>();
  const [filter, setFilter] = useState<Filter>("all");
  const waitingCount = rows.filter((row) => row.kind === "waiting").length;
  const failedCount = rows.filter((row) => row.kind === "failed").length;
  // Filters only earn their place when there are two kinds to tell apart.
  const showFilters = waitingCount > 0 && failedCount > 0;
  const visible = useMemo(
    () =>
      !showFilters || filter === "all"
        ? rows
        : rows.filter((row) => row.kind === (filter === "waiting" ? "waiting" : "failed")),
    [rows, filter, showFilters],
  );

  return (
    <section aria-labelledby="home-attention-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2
          id="home-attention-heading"
          className="flex items-baseline gap-2 text-[17px] font-semibold text-[var(--text-primary)]"
        >
          {tr("home.attention.heading", "Action required")}
          <span className="text-body font-medium text-[var(--text-muted)]">{rows.length}</span>
        </h2>
        {showFilters ? (
          <div role="group" aria-label={tr("home.attention.filter", "Filter")} className="flex gap-4">
            <FilterButton active={filter === "all"} onClick={() => setFilter("all")} count={rows.length}>
              {tr("home.attention.filterAll", "All")}
            </FilterButton>
            <FilterButton active={filter === "waiting"} onClick={() => setFilter("waiting")} count={waitingCount}>
              {tr("home.attention.filterWaiting", "Waiting on you")}
            </FilterButton>
            <FilterButton active={filter === "failed"} onClick={() => setFilter("failed")} count={failedCount}>
              {tr("home.attention.filterFailed", "Failed")}
            </FilterButton>
          </div>
        ) : null}
      </div>
      <ul
        ref={fade.ref}
        className="-mx-3 flex flex-col gap-px overflow-y-auto overscroll-contain"
        style={{ ...fade.style, maxHeight: LIST_MAX_HEIGHT_PX } as CSSProperties}
      >
        {visible.map((row) => (
          <AttentionRowItem
            key={row.id}
            row={row}
            now={now}
            preview={row.runId ? (previews[row.runId] ?? null) : null}
            selected={row.id === selectedRowId}
            onOpen={onOpen}
          />
        ))}
      </ul>
    </section>
  );
}

function FilterButton({
  active,
  count,
  onClick,
  children,
}: {
  active: boolean;
  count: number;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "pb-0.5 text-small transition-colors duration-fast ease-out",
        active
          ? "font-medium text-[var(--text-primary)] shadow-[inset_0_-1.5px_0_var(--text-primary)]"
          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
      )}
    >
      {children} <span className="font-normal text-[var(--text-muted)]">{count}</span>
    </button>
  );
}

const ROW_CLASS =
  "group/row flex w-full items-start gap-3 rounded-md px-3 py-3 text-left transition-colors duration-base ease-out hover:bg-[var(--bg-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

function AttentionRowItem({
  row,
  now,
  preview,
  selected,
  onOpen,
}: {
  row: AttentionRow;
  now: number;
  preview: RunPreview | null;
  selected: boolean;
  onOpen: (row: AttentionRow) => void;
}) {
  const timeZone = useTimeZone();
  const chip = attentionChip(row);
  const tone = CHIP_TONE[chip];
  const Icon = tone.icon;
  const phrase = attentionPhrase(row, preview?.focusLabel ?? null);
  const panel = opensReviewPanel(row);
  const action = panel ? tr("home.attention.review", "Review") : tr("home.attention.open", "Open");

  const body = (
    <>
      <span
        aria-hidden
        className="mt-px grid size-6 shrink-0 place-items-center rounded-[6px]"
        style={{ background: tone.tint, color: tone.ink }}
      >
        <Icon className={cn("size-3.5", chip === "preparing" && "motion-safe:animate-spin")} strokeWidth={2} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-body font-medium text-[var(--text-primary)]">{row.title}</span>
        <span className="truncate text-small text-[var(--text-secondary)]">{phrase}</span>
        {preview?.graph ? (
          <WorkflowRunGraph graph={preview.graph} size="row" className="mt-1.5" />
        ) : null}
      </span>
      <span
        className="mt-0.5 inline-flex shrink-0 items-center gap-[5px] rounded-full border border-solid border-[var(--border-subtle)] px-2 py-px text-[11px] text-[var(--text-secondary)]"
      >
        <span aria-hidden className="size-1.5 rounded-full" style={{ background: tone.dot }} />
        {ATTENTION_CHIP_LABEL[chip]}
      </span>
      {/* The wait time and the action share one slot: the action replaces the
          time on hover or focus, so it never reserves empty space on the right. */}
      <span className="relative mt-px h-6 w-16 shrink-0">
        <span className="absolute inset-0 flex items-center justify-end text-small tabular-nums text-[var(--text-muted)] transition-opacity duration-fast ease-out group-hover/row:opacity-0 group-focus-visible/row:opacity-0">
          {row.at != null ? formatRunTimestamp(now, row.at, timeZone) : ""}
        </span>
        <span
          aria-hidden
          className="absolute inset-0 grid place-items-center rounded-[6px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] text-small font-medium text-[var(--text-primary)] opacity-0 transition-opacity duration-fast ease-out group-hover/row:opacity-100 group-focus-visible/row:opacity-100"
        >
          {action}
        </span>
      </span>
    </>
  );

  const label = `${action}: ${row.title}, ${phrase}`;
  return (
    <li className={cn("shrink-0 rounded-md", selected && "bg-[var(--bg-tertiary)]")}>
      {panel ? (
        <button
          type="button"
          onClick={() => onOpen(row)}
          aria-label={label}
          aria-expanded={selected}
          className={cn(ROW_CLASS, selected && "hover:bg-transparent")}
        >
          {body}
        </button>
      ) : (
        <Link to={row.href} aria-label={label} className={ROW_CLASS}>
          {body}
        </Link>
      )}
    </li>
  );
}
