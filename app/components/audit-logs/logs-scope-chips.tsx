import { useTranslation } from "react-i18next";

import type { ScopeChip } from "~/utils/audit-logs-scope";
import { cn } from "~/utils/cn";

/**
 * A row of toggle chips that narrow an Audit Logs list to one scope, such as
 * the chats in one state. The active chip shows as pressed, and a chip can
 * carry a color dot. It renders nothing without chips.
 */
export function LogsScopeChips({
  chips,
  active,
  onChange,
  ariaLabel,
  className,
}: {
  chips: ScopeChip[];
  active: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
}) {
  const { t } = useTranslation("common");
  if (chips.length === 0) return null;

  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-1.5", className)} role="group" aria-label={ariaLabel}>
      {chips.map((chip) => {
        const isActive = chip.value === active;
        return (
          <button
            key={chip.value === "" ? "all" : chip.value}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(chip.value)}
            className={cn(
              "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] border border-solid px-3 text-small font-medium shadow-elevation-0 transition-colors duration-fast ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
              isActive
                ? "border-[var(--border-default)] bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]",
            )}
          >
            {chip.color == null ? null : (
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: chip.color }}
                aria-hidden
              />
            )}
            <span className="whitespace-nowrap">{chip.i18nKey ? t(chip.i18nKey, chip.label) : chip.label}</span>
          </button>
        );
      })}
    </div>
  );
}
