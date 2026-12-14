import { useTranslation } from "react-i18next";

import { formatCompactTokens } from "~/utils/format";

export type ContextUsageBarProps = {
  usage: { used: number; limit: number | null; compacted: boolean } | null;
};

export function ContextUsageBar({ usage }: ContextUsageBarProps) {
  const { t } = useTranslation();

  if (usage == null || usage.limit == null || usage.limit <= 0) return null;

  const { used, limit, compacted } = usage;
  const label = `${formatCompactTokens(used)} / ${formatCompactTokens(limit)}`;

  return (
    <div
      className="mb-[6px] flex w-full items-center gap-[10px] px-[4px]"
      role="group"
      aria-label={t("chat.contextUsage", "Context window usage")}
    >
      <div
        className="h-[4px] min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--bg-tertiary)]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        aria-valuetext={`${formatCompactTokens(used)} of ${formatCompactTokens(limit)} tokens`}
      >
        <div
          className="h-full rounded-full bg-[var(--text-secondary)] transition-[width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: `${Math.min(100, Math.max(1, (used / limit) * 100))}%` }}
        />
      </div>
      <span className="shrink-0 text-caption tabular-nums text-[var(--text-muted)]">{label}</span>
      {compacted && (
        <span className="shrink-0 text-caption text-[var(--text-muted)]">
          {t("chat.compacted", "compacted")}
        </span>
      )}
    </div>
  );
}
