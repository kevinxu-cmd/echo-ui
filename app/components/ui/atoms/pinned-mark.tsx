import type { ComponentPropsWithoutRef } from "react";
import { Pin } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "~/utils/cn";

const PINNED_ACCENT_CLASS = "text-[var(--accent-orange)] [&>svg]:rotate-45";

export const PINNED_BADGE_CLASS = cn(
  "absolute -right-2 -top-2 z-20 flex size-6 items-center justify-center rounded-full border border-solid border-border-default bg-[var(--bg-primary)] shadow-elevation-1",
  PINNED_ACCENT_CLASS,
);

/**
 * The pin that marks an item as pinned, such as a chat in the sidebar or a
 * card in a library.
 *
 * `muted` is the quiet inline mark; `accent` is orange and tilted, for a
 * badge on a card's corner. It announces itself as "Pinned", so it needs no
 * label of its own.
 */
// Spreads the rest onto its span, so a Tooltip can wrap it (`<Tooltip label=…><PinnedMark /></Tooltip>`).
export function PinnedMark({
  className,
  variant = "muted",
  ...props
}: Omit<ComponentPropsWithoutRef<"span">, "children"> & {
  variant?: "muted" | "accent";
}) {
  const { t } = useTranslation();
  const label = t("sidebar.pinned", "Pinned");
  return (
    <span
      {...props}
      role="img"
      aria-label={label}
      className={cn(
        "inline-flex shrink-0 items-center text-[var(--text-muted)]",
        variant === "accent" && PINNED_ACCENT_CLASS,
        className,
      )}
    >
      <Pin className="size-3.5" strokeWidth={2} aria-hidden />
    </span>
  );
}
