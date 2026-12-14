import { Wrench } from "lucide-react";
import { useTranslation } from "react-i18next";

import { ProviderIcon } from "~/components/icons/provider-icon";
import { cn } from "~/utils/cn";

const MAX_CONNECTOR_ICONS = 3;

export const CONNECTOR_OVERFLOW_CLASS =
  "shrink-0 text-[11px] font-medium text-[var(--text-muted)] tabular-nums";

/**
 * The logos of the tools an agent or workflow connects to: up to three, then a
 * +N count for the rest. Each logo is labeled with its provider for assistive
 * technology.
 *
 * With no providers, it shows a muted dash, which holds the place in a table
 * column, or, with `showToolMark`, a wrench for an agent that uses only
 * built-in tools. The agent and workflow cards show it after the item's name,
 * and the workflow library's list view shows it in a column.
 */
export function ConnectorMarks({
  providers,
  showToolMark = false,
  max = MAX_CONNECTOR_ICONS,
  className,
}: {
  /** Provider ids, such as "github" or "slack", in the order to show them. */
  providers: string[];
  /** With no providers, shows a wrench for built-in tools in place of the dash. */
  showToolMark?: boolean;
  /** How many logos to show before the rest collapse into a count. */
  max?: number;
  className?: string;
}) {
  const { t } = useTranslation("common");
  if (providers.length === 0) {
    if (!showToolMark) {
      return <span className="text-[var(--text-disabled)]">-</span>;
    }
    return (
      <span
        data-connectors
        data-builtin-tools
        role="img"
        aria-label={t("workflow.usesBuiltInTools", "Uses built-in tools")}
        className={cn("flex shrink-0 items-center text-[var(--text-muted)]", className)}
      >
        <Wrench size={14} strokeWidth={2} aria-hidden />
      </span>
    );
  }
  const shown = providers.slice(0, max);
  const hidden = providers.length - shown.length;
  return (
    <span data-connectors className={cn("flex shrink-0 items-center gap-1", className)}>
      {shown.map((provider) => (
        <span
          key={provider}
          role="img"
          aria-label={t("workflow.usesProvider", "Uses {{provider}}", { provider })}
          className="flex"
        >
          <ProviderIcon slug={provider} size={14} />
        </span>
      ))}
      {hidden > 0 ? <span className={CONNECTOR_OVERFLOW_CLASS}>+{hidden}</span> : null}
    </span>
  );
}
