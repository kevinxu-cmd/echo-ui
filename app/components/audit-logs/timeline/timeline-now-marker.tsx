import type { ReactNode, Ref } from "react";
import { useTranslation } from "react-i18next";

export function TimelineNowPill({ children, ref }: { children?: ReactNode; ref?: Ref<HTMLSpanElement> }) {
  const { t } = useTranslation("common");
  return (
    <span ref={ref} className="absolute right-0 top-1/2 flex h-[18px] -translate-y-1/2 items-center gap-1 rounded-full bg-[var(--accent-blue)] px-2 text-[11px] font-medium leading-none tabular-nums text-[var(--text-inverse)]">
      {t("logs.now", "Now")}
      {children != null ? <span className="opacity-80">{children}</span> : null}
    </span>
  );
}

export function TimelineNowLine() {
  return (
    <span
      className="pointer-events-none absolute inset-y-0 right-0 w-px bg-[var(--accent-blue)]"
      aria-hidden
    />
  );
}
