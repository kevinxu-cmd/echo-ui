import type { AgentVisibility, SettableAgentVisibility } from "~/lib/agents.server";

/**
 * User-facing copy for resource visibility tiers.
 * Mirrors ``ai/architecture.md`` §2.3 and ``app/resource/service.py`` policy.
 */
export type ResourceVisibilityTier = SettableAgentVisibility;

export type VisibilityTierHelp = {
  label: string;
  body: string;
};

export const AGENT_VISIBILITY_TIER_HELP: Record<ResourceVisibilityTier, VisibilityTierHelp> = {
  org_level: {
    label: "Organization",
    body: "Everyone in your org can use this agent. Org admins can edit it.",
  },
  team_level: {
    label: "Team",
    body: "The teams you select can use this agent. Their team admins can edit it.",
  },
  personal: {
    label: "Personal",
    body: "Your agent. Under the org it's just you. Scope it to one or more teams and those teams' admins can use and edit it too.",
  },
};

/** Global note shown beneath the per-tier copy: org admins override every tier. */
export const AGENT_VISIBILITY_ADMIN_NOTE = "Org admins have full access to every agent.";

export function visibilityUsesTeamPicker(visibility: AgentVisibility): boolean {
  return visibility === "personal" || visibility === "team_level";
}

export function visibilityRequiresTeams(visibility: AgentVisibility): boolean {
  return visibility === "team_level";
}

export function teamIdsForAgentVisibility(
  visibility: AgentVisibility,
  selectedTeamIds: string[],
): string[] {
  if (visibility === "org_level") return [];
  return selectedTeamIds;
}

// The chat wizard's "Everyone in the team can view" toggle is not a wire field:
// unchecked means `personal` carrying the same teams, which the backend reads as
// creator + team admins + org admins.
export function chatScopeForRequest({
  visibility,
  selectedTeamIds,
  allTeamMembers,
}: {
  visibility: SettableAgentVisibility;
  selectedTeamIds: string[];
  allTeamMembers: boolean;
}): { visibility: SettableAgentVisibility; teamIds: string[] } {
  const resolved: SettableAgentVisibility =
    visibility === "team_level" && !allTeamMembers ? "personal" : visibility;
  return {
    visibility: resolved,
    teamIds: teamIdsForAgentVisibility(resolved, selectedTeamIds),
  };
}
