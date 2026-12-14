/**
 * Replay progress banner for a whole-conversation rerun (design §4.10).
 *
 * A conversation rerun sends turns on its own, so the thread must say so while
 * it happens and must always offer a way out. Sits above the composer, states
 * position in the queue, and owns the only Stop control. Presentation-only.
 */
import { RefreshCw, Square } from "lucide-react";

export type ChatRerunProgressProps = {
  /** The position of the turn being replayed, counted from 1. */
  current: number;
  /** The number of turns the replay sends. */
  total: number;
  /** Called when the reader clicks Stop. */
  onStop: () => void;
};

/**
 * The banner above the composer while a conversation rerun replays, such as
 * "Replaying 3 of 6…", with the replay's only Stop button. It is a polite live
 * region, so screen readers announce its progress.
 */
export function ChatRerunProgress({ current, total, onStop }: ChatRerunProgressProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-[6px] flex items-center gap-[8px] rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-[10px] py-[6px]"
    >
      <RefreshCw
        className="size-[14px] shrink-0 animate-spin text-[var(--text-muted)]"
        strokeWidth={2}
        aria-hidden
      />
      <span className="min-w-0 flex-1 truncate text-small text-[var(--text-secondary)]">
        {`Replaying ${current} of ${total}…`}
      </span>
      <button
        type="button"
        onClick={onStop}
        className="flex shrink-0 items-center gap-[4px] rounded-[6px] px-[8px] py-[3px] text-small font-medium text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        <Square className="size-[12px]" strokeWidth={2.4} aria-hidden />
        Stop
      </button>
    </div>
  );
}
