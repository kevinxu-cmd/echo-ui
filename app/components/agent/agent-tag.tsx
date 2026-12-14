import { X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Badge, type BadgeProps } from "~/components/ui/atoms/badge";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/**
 * Shared agent tag pill. One neutral look across the Agent Library, the agent-page
 * details panel, and chat → agent settings.
 *
 *   - Display:   <Tag label="Marketing" />              (no affordance)
 *   - Removable: <Tag label="Marketing" onRemove={…} /> (trailing ×)
 *
 * Pair with {@link TagList} for read-only, overflow-aware display (table rows).
 */

type TagSize = Extract<BadgeProps["size"], "sm" | "md">;

export function Tag({
  label,
  onRemove,
  size = "md",
  className = "",
}: {
  label: string;
  onRemove?: () => void;
  size?: TagSize;
  className?: string;
}) {
  const { t } = useTranslation("common");
  return (
    <Badge size={size} className={className}>
      <span className="min-w-0 truncate">{label}</span>
      {onRemove ? (
        <Tooltip label={t("agent.removeTag", "Remove tag")}>
          <button
            type="button"
            onClick={onRemove}
            aria-label={t("agent.removeTagLabel", { label, defaultValue: "Remove tag {{label}}" })}
            className="-mr-1 inline-flex size-[18px] shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors duration-fast ease-out hover:bg-black/5 hover:text-[var(--text-primary)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-default)]"
          >
            <X className={size === "sm" ? "size-3" : "size-3.5"} strokeWidth={2} aria-hidden />
          </button>
        </Tooltip>
      ) : null}
    </Badge>
  );
}

/**
 * Read-only, overflow-aware row of tags for dense surfaces (library table cells).
 * Shows up to `max` pills, then a "+N" counter that stays visible as pills clip.
 */
export function TagList({
  tags,
  max = 2,
  size = "sm",
}: {
  tags: readonly string[];
  max?: number;
  size?: TagSize;
}) {
  const { t } = useTranslation("common");
  if (tags.length === 0) {
    return <span className="text-[var(--text-disabled)]">{t("agent.noTags", "-")}</span>;
  }
  const shown = tags.slice(0, max);
  const extra = tags.length - shown.length;
  return (
    <div className="flex min-w-0 items-center gap-1">
      <div className="flex min-w-0 items-center gap-1 overflow-hidden">
        {shown.map((t) => (
          <Tag key={t} label={t} size={size} className="shrink-0" />
        ))}
      </div>
      {extra > 0 ? (
        <span
          className="shrink-0 text-small font-medium leading-none text-[var(--text-secondary)] tabular-nums"
        >
          +{extra}
        </span>
      ) : null}
    </div>
  );
}
