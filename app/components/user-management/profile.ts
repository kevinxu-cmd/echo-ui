/**
 * Pure, React-free selectors for the Profile page's role display. Derives a
 * member's complete workspace affiliation — workspace role, per-team roles, and
 * job role — from the domain data, so the component stays a thin renderer and the
 * role logic is unit-tested. Swap the data source (Convex) without touching this.
 */
import type { Member, Role, Team, TeamRole } from "./types";

export type TeamAffiliation = { team: Team; role: TeamRole };

export type ProfileAffiliation = {
  workspaceName: string;
  /** The member's workspace-scoped role (shown once, in the headline). */
  workspaceRole: Role;
  /** Job role for the header, or null when unset. */
  jobTitle: string | null;
  /** Every team the member belongs to, each with its own team role. No truncation. */
  teams: TeamAffiliation[];
};

/** Admins surface above members; equal roles fall back to team name. */
const TEAM_ROLE_RANK: Record<TeamRole, number> = { admin: 0, member: 1 };

export function profileAffiliation(
  member: Member,
  teams: Team[],
  workspaceName: string,
): ProfileAffiliation {
  const teamsById = new Map(teams.map((t) => [t.id, t]));

  const affiliations: TeamAffiliation[] = [];
  for (const teamId of member.teamIds) {
    const team = teamsById.get(teamId);
    if (!team) continue; // drop dangling ids so display never shows a phantom team
    affiliations.push({ team, role: member.teamRoles?.[teamId] ?? "member" });
  }

  affiliations.sort((a, b) => {
    const byRole = TEAM_ROLE_RANK[a.role] - TEAM_ROLE_RANK[b.role];
    return byRole !== 0 ? byRole : a.team.name.localeCompare(b.team.name);
  });

  const trimmedTitle = member.jobTitle?.trim();

  return {
    workspaceName,
    workspaceRole: member.role,
    jobTitle: trimmedTitle ? trimmedTitle : null,
    teams: affiliations,
  };
}

/** "Jane Doe" + "Engineer" → "Jane Doe, Engineer"; no job role → name alone. */
export function profileHeaderTitle(name: string, jobTitle: string | null): string {
  return jobTitle ? `${name}, ${jobTitle}` : name;
}
