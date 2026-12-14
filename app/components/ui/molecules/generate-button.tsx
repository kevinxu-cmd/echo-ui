import { Sparkles } from "lucide-react";

import { cn } from "~/utils/cn";
import { Spinner } from "../atoms/spinner";
import { Tooltip } from "./tooltip";

export type GenerateButtonProps = {
  /** Accessible name and tooltip, e.g. "Generate description". */
  label: string;
  /** Tooltip and accessible name while `loading`. */
  loadingLabel: string;
  onGenerate: () => void;
  loading?: boolean;
  /**
   * Why generating is unavailable right now. Set, it disables the button and
   * becomes the tooltip, so the person learns what to do instead of meeting a
   * dead control.
   */
  disabledReason?: string | null;
  className?: string;
};

/**
 * Icon-only "AI writes this for you" action, sized to sit inside the field it
 * fills (bottom-right of a textarea) rather than on a line of its own.
 *
 * Plain `Sparkles` is the app-wide mark for that promise; `WandSparkles` is
 * the skill kind and must not appear here.
 *
 * Unavailable is `aria-disabled`, not `disabled`: a disabled button swallows
 * the pointer events the tooltip needs, which would hide the one sentence
 * explaining why it is off.
 */
export function GenerateButton({
  label,
  loadingLabel,
  onGenerate,
  loading = false,
  disabledReason = null,
  className,
}: GenerateButtonProps) {
  const unavailable = loading || disabledReason != null;
  const name = loading ? loadingLabel : label;
  return (
    <Tooltip label={disabledReason ?? name}>
      <button
        type="button"
        aria-label={name}
        aria-disabled={unavailable || undefined}
        aria-busy={loading || undefined}
        onClick={() => {
          if (!unavailable) onGenerate();
        }}
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-fast ease-out focus:outline-none focus-visible:shadow-[var(--shadow-focus)]",
          unavailable
            ? "cursor-not-allowed"
            : "hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)] active:bg-[var(--bg-tertiary)]",
          disabledReason != null && !loading && "text-[var(--text-disabled)]",
          className,
        )}
      >
        {loading ? (
          <Spinner className="size-3.5" />
        ) : (
          <Sparkles aria-hidden className="size-3.5" strokeWidth={2} />
        )}
      </button>
    </Tooltip>
  );
}
