import type { Member, Role, Team, TeamRole } from "~/components/user-management/types";

export type BackendMember = {
  user_id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  is_admin: boolean;
  disabled: boolean;
  added_by: string | null;
  added_at: string;
  teams: { team_id: string; is_team_admin: boolean }[];
};

export type BackendTeam = {
  id: string;
  org_id: string;
  name: string;
  created_at: string;
};

export type BackendMemberList = {
  org_id: string;
  tier: string;
  member_limit: number;
  items: BackendMember[];
};

export type BackendTeamList = {
  org_id: string;
  tier: string;
  items: BackendTeam[];
};

export function nameFromEmail(email: string): { firstName: string; lastName: string } {
  const local = email.split("@")[0] ?? email;
  const parts = local.split(/[._-]+/).filter(Boolean);
  const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : "");
  return { firstName: cap(parts[0] ?? local), lastName: cap(parts[1] ?? "") };
}

function splitDisplayName(displayName: string): { firstName: string; lastName: string } {
  const parts = displayName.trim().split(/\s+/);
  return { firstName: parts[0] ?? "", lastName: parts.slice(1).join(" ") };
}

export function mapMember(raw: BackendMember): Member {
  let firstName = raw.first_name ?? "";
  let lastName = raw.last_name ?? "";
  if (!firstName && !lastName) {
    if (raw.display_name) {
      ({ firstName, lastName } = splitDisplayName(raw.display_name));
    } else {
      ({ firstName, lastName } = nameFromEmail(raw.email));
    }
  }

  let role: Role = "member";
  if (raw.is_admin) role = "admin";

  const teamIds = raw.teams.map((t) => t.team_id);
  const teamRoles: Record<string, TeamRole> = {};
  for (const t of raw.teams) {
    teamRoles[t.team_id] = t.is_team_admin ? "admin" : "member";
  }

  return {
    id: raw.user_id,
    firstName,
    lastName,
    email: raw.email,
    role,
    status: raw.disabled ? "deactivated" : "active",
    teamIds,
    teamRoles,
    joinedAt: new Date(raw.added_at).getTime(),
  };
}

export function mapTeam(raw: BackendTeam): Team {
  return {
    id: raw.id,
    name: raw.name,
    createdAt: new Date(raw.created_at).getTime(),
  };
}

