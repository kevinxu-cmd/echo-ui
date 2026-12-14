/**
 * Header "⬆ Share" control — raises a chat's visibility after creation
 * (design §4.11, plan B6/D2). Chats are always created Personal; this menu is
 * the only place sharing happens.
 *
 * Draft-state pattern: the three tiers + team picker edit a local draft seeded
 * from props each time the menu opens; nothing is persisted until Apply, which
 * hands the draft to `onApply` (the route wires that to `PATCH /chats/{id}`
 * with optimistic update + rollback). Team visibility keeps the
 * `visibilityRequiresTeams` invariant: Apply stays disabled until a team is
 * picked, so an invalid scope is unreachable from the UI.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Building2, Lock, Share2, Users } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import {
  Menu,
  MenuContent,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "~/components/ui/molecules/menu";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { TeamScopeDropdown } from "~/components/agent/team-scope-dropdown";
import type { AgentVisibility, TeamOption } from "~/lib/agents.server";
import {
  AGENT_VISIBILITY_TIER_HELP,
  teamIdsForAgentVisibility,
  visibilityRequiresTeams,
  visibilityUsesTeamPicker,
} from "~/lib/resource-visibility";

/** Same icon language as the setup wizard's step-two visibility section. */
const VISIBILITY_TIERS: { value: AgentVisibility; label: string; icon: typeof Lock }[] = [
  { value: "personal", label: AGENT_VISIBILITY_TIER_HELP.personal.label, icon: Lock },
  { value: "team_level", label: AGENT_VISIBILITY_TIER_HELP.team_level.label, icon: Users },
  { value: "org_level", label: AGENT_VISIBILITY_TIER_HELP.org_level.label, icon: Building2 },
];

const TIER_VALUES = new Set<string>(VISIBILITY_TIERS.map((tier) => tier.value));

/**
 * 36px square at the Agent button's radius, so the two header controls read as
 * one row rather than a 32px pill beside a 36px one.
 */
const TRIGGER_CLASS = "size-9 rounded-[12px]";

export type ChatShareMenuProps = {
  /** The chat's current (persisted) visibility. */
  visibility: AgentVisibility;
  /** The chat's current (persisted) team scope. */
  teamIds: string[];
  /** The teams the team picker offers. */
  teams: TeamOption[];
  /** No chat exists yet: the trigger is inert, with a tooltip that explains why. */
  disabled?: boolean;
  /** Receives the applied visibility and team ids when the reader clicks Apply. */
  onApply: (visibility: AgentVisibility, teamIds: string[]) => Promise<void> | void;
  /** Storybook-only: render with the panel already open. */
  defaultOpen?: boolean;
};

/**
 * The Share control in a chat's header, which sets who can see the chat:
 * Personal, Team, or Organization. Chats start Personal, and this menu is the
 * only place to share one.
 *
 * Choices in the menu are a draft until Apply hands them to `onApply`; closing
 * the menu without applying discards them. Team needs at least one team, so
 * Apply stays disabled until one is picked. Before the chat exists
 * (`disabled`), the trigger is inert, with a tooltip that explains why.
 */
export function ChatShareMenu({
  visibility,
  teamIds,
  teams,
  disabled = false,
  onApply,
  defaultOpen = false,
}: ChatShareMenuProps) {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(defaultOpen);
  const [draftVisibility, setDraftVisibility] = useState<AgentVisibility>(visibility);
  const [draftTeamIds, setDraftTeamIds] = useState<string[]>(teamIds);

  const handleOpenChange = (next: boolean) => {
    if (next) {
      // Re-seed the draft from the persisted scope on every open, so an
      // abandoned edit (close without Apply) never leaks into the next one.
      setDraftVisibility(visibility);
      setDraftTeamIds(teamIds);
    }
    setOpen(next);
  };

  const handleTierChange = (value: string) => {
    if (!TIER_VALUES.has(value)) return;
    const tier = value as AgentVisibility;
    setDraftVisibility(tier);
    if (tier === "org_level") setDraftTeamIds([]);
  };

  const applyDisabled = visibilityRequiresTeams(draftVisibility) && draftTeamIds.length === 0;

  const handleApply = () => {
    void onApply(draftVisibility, teamIdsForAgentVisibility(draftVisibility, draftTeamIds));
    setOpen(false);
  };

  if (disabled) {
    return (
      <Tooltip label={t("chat.share.disabledHint", "Send a message first; chats start Personal")} side="bottom" align="end">
        {/* Tooltip wraps the disabled button in a focusable span itself, so the reason is one hover or one Tab away. */}
        <Button variant="secondary" size="icon" className={TRIGGER_CLASS} aria-label={t("chat.share.trigger", "Share")} disabled>
          <Share2 className="size-[18px]" size={18} strokeWidth={2} aria-hidden />
        </Button>
      </Tooltip>
    );
  }

  return (
    <Menu open={open} onOpenChange={handleOpenChange}>
      {/* Icon-only, so the name lives in the tooltip and the aria-label rather
          than in a word the header does not have room for. */}
      <Tooltip label={t("chat.share.trigger", "Share")} side="bottom" align="end">
        <MenuTrigger asChild>
          <Button variant="secondary" size="icon" className={TRIGGER_CLASS} aria-label={t("chat.share.trigger", "Share")}>
            <Share2 className="size-[18px]" size={18} strokeWidth={2} aria-hidden />
          </Button>
        </MenuTrigger>
      </Tooltip>
      <MenuContent align="end" sideOffset={4} className="max-h-none w-[280px] overflow-visible">
        <MenuLabel>{t("chat.share.whoCanSee", "Who can see this chat")}</MenuLabel>
        <MenuRadioGroup value={draftVisibility} onValueChange={handleTierChange}>
          {VISIBILITY_TIERS.map((tier) => {
            const Icon = tier.icon;
            return (
              // preventDefault on select keeps the menu open: picking a tier is
              // an edit to the draft, not a final action; Apply commits it.
              <MenuRadioItem key={tier.value} value={tier.value} onSelect={(event) => event.preventDefault()}>
                <span className="flex min-w-0 items-center gap-2">
                  <Icon aria-hidden className="size-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} />
                  <span className="truncate">{tier.label}</span>
                </span>
              </MenuRadioItem>
            );
          })}
        </MenuRadioGroup>
        {visibilityUsesTeamPicker(draftVisibility) ? (
          <div className="px-2.5 pb-1 pt-2">
            <TeamScopeDropdown
              teams={teams}
              selectedIds={draftTeamIds}
              onChange={setDraftTeamIds}
              required={visibilityRequiresTeams(draftVisibility)}
              hint={
                visibilityRequiresTeams(draftVisibility)
                  ? t("chat.share.teamsRequiredHint", "Choose which teams can see this chat.")
                  : t("chat.share.teamsOptionalHint", "Optional: admins of these teams can see this chat too.")
              }
            />
          </div>
        ) : null}
        <MenuSeparator />
        <div className="flex justify-end px-1 pb-1 pt-1">
          <Button size="sm" onClick={handleApply} disabled={applyDisabled}>
            {t("chat.share.apply", "Apply")}
          </Button>
        </div>
      </MenuContent>
    </Menu>
  );
}
