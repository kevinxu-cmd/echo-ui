import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";

import { Menu, MenuCheckboxItem, MenuContent, MenuScroll, MenuTrigger } from "~/components/ui/molecules/menu";
import type { TeamOption } from "~/lib/agents.server";

type TeamScopeDropdownProps = {
  teams: TeamOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  required?: boolean;
  hint?: string;
  disabled?: boolean;
  /**
   * Dense form rows (the workflow overview panel) where this sits beside a
   * `h-8` select and has to match it: 32px tall, 12px label, secondary fill.
   */
  compact?: boolean;
};

function teamSummaryLabel(teams: TeamOption[], selectedIds: string[], t: ReturnType<typeof useTranslation>["t"]): string {
  if (selectedIds.length === 0) return t("agent.noTeamsSelected", "No teams selected");
  const names = teams.filter((tm) => selectedIds.includes(tm.teamId)).map((tm) => tm.name);
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]}, ${names[1]}`;
  return t("agent.nTeamsSelected", { count: names.length, defaultValue: "{{count}} teams selected" });
}

export function TeamScopeDropdown({
  teams,
  selectedIds,
  onChange,
  required = false,
  hint,
  disabled = false,
  compact = false,
}: TeamScopeDropdownProps) {
  const { t } = useTranslation("common");
  const summary = teamSummaryLabel(teams, selectedIds, t);

  return (
    <div className="min-w-0">
      {hint ? (
        <p className="mb-1 text-[11px] leading-snug text-[var(--text-secondary)]">{hint}</p>
      ) : null}
      {/* Non-modal: it opens inside other panels (the chat share menu), where a modal menu would swallow the first click on Apply. */}
      <Menu modal={false}>
        <MenuTrigger asChild>
          <button
            type="button"
            disabled={disabled || teams.length === 0}
            className={`group flex w-full min-w-0 items-center justify-between gap-2 border border-solid text-left text-[var(--text-primary)] transition-colors focus:outline-none ${
              compact
                ? "h-8 rounded-[8px] border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] px-2.5 text-small font-medium focus-visible:shadow-[var(--shadow-focus)]"
                : "min-h-[36px] rounded-[6px] border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2 py-1.5 text-body focus:border-[var(--border-default)]"
            } ${
              disabled || teams.length === 0
                ? "cursor-not-allowed opacity-60"
                : "cursor-pointer hover:border-[var(--border-default)]"
            }`}
          >
            <span className="min-w-0 truncate">
              {teams.length === 0 ? t("agent.noTeamsAvailable", "No teams available") : summary}
              {required && selectedIds.length === 0 ? (
                <span className="text-[var(--accent-red)]"> *</span>
              ) : null}
            </span>
            <ChevronDown
              className={`${compact ? "size-3.5" : "size-4"} shrink-0 text-[var(--text-secondary)] transition-transform group-data-[state=open]:rotate-180`}
              strokeWidth={2}
              aria-hidden
            />
          </button>
        </MenuTrigger>
        <MenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)]">
          <MenuScroll>
            {teams.map((team) => {
              const checked = selectedIds.includes(team.teamId);
              return (
                <MenuCheckboxItem
                  key={team.teamId}
                  checked={checked}
                  onCheckedChange={(next) =>
                    onChange(next ? [...selectedIds, team.teamId] : selectedIds.filter((id) => id !== team.teamId))
                  }
                >
                  {team.name}
                </MenuCheckboxItem>
              );
            })}
          </MenuScroll>
        </MenuContent>
      </Menu>
    </div>
  );
}
