import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

const TONE = {
  yellow: "var(--accent-yellow)",
  blue: "var(--accent-blue)",
  red: "var(--accent-red)",
} as const;

/**
 * The part of a run that waits on a person, drawn the same way wherever it appears: the step as the
 * heading and a "Your turn" pill, with no tint and no inner card. The wait kind's colour lives only in
 * the pill's dot. It pulls no rule of its own above it, so it sits flush under the previous section.
 */
export function YourTurnSection({
  tone,
  icon,
  title,
  kind,
  ariaLabel = title,
  yours = true,
  children,
}: {
  tone: keyof typeof TONE;
  icon: ReactNode;
  title: string;
  /** The wait kind, read out after the title; the pill says whose turn it is. */
  kind: string;
  ariaLabel?: string;
  /** False when the viewer can only watch: the pill would promise a decision they cannot make. */
  yours?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation("common");
  const dot = TONE[tone];
  return (
    <section
      aria-label={ariaLabel}
      className="flex shrink-0 flex-col gap-3 border-b border-solid border-[var(--border-subtle)] px-4 py-4"
    >
      <div className="flex items-center gap-2 text-[var(--text-primary)] motion-safe:animate-your-turn-in">
        {icon}
        <h3 className="min-w-0 flex-1 truncate text-paragraph font-semibold">
          {title}
          <span className="sr-only">, {kind}</span>
        </h3>
        {yours ? (
          <span className="inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--text-primary)] pl-[7px] pr-[9px] text-[11px] font-semibold text-[var(--bg-primary)]">
            <span
              aria-hidden
              className="relative size-1.5 rounded-full"
              style={{ background: dot, boxShadow: `0 0 0 3px color-mix(in srgb, ${dot} 30%, transparent)` }}
            >
              <span className="absolute inset-0 rounded-full motion-safe:animate-your-turn-ping" style={{ background: dot }} />
            </span>
            {t("home.review.yourTurn", "Your turn")}
          </span>
        ) : null}
      </div>
      <div className="flex flex-col gap-3 motion-safe:animate-your-turn-in motion-safe:[animation-delay:40ms]">{children}</div>
    </section>
  );
}
