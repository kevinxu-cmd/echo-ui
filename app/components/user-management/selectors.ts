/**
 * Pure, React-free selectors for User Management: filtering, sorting, and stats.
 * These are the unit-tested core; the hook is a thin stateful wrapper over them.
 */
import type {
  Member,
  MemberSortKey,
  MemberStatus,
  Role,
  SortDir,
  Team,
} from "./types";
import { DEFAULT_SEAT_LIMIT, ROLE_RANK } from "./types";
import { fullName } from "./helpers";

export type RoleFilter = "all" | Role;
export type StatusFilter = "all" | MemberStatus;
export type TeamFilter = "all" | string;

export type MemberFilters = {
  search: string;
  role: RoleFilter;
  status: StatusFilter;
  team: TeamFilter;
};

export function isAdminRole(role: Role): boolean {
  return role === "owner" || role === "admin";
}

export function filterMembers(members: Member[], f: MemberFilters): Member[] {
  const q = f.search.trim().toLowerCase();
  return members.filter((m) => {
    if (f.role !== "all" && m.role !== f.role) return false;
    if (f.status !== "all" && m.status !== f.status) return false;
    if (f.team !== "all" && !m.teamIds.includes(f.team)) return false;
    if (q) {
      const haystack = `${fullName(m)} ${m.email}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function sortMembers(
  members: Member[],
  key: MemberSortKey,
  dir: SortDir,
): Member[] {
  const factor = dir === "asc" ? 1 : -1;
  const next = [...members];
  next.sort((a, b) => {
    let cmp = 0;
    if (key === "name") {
      cmp = fullName(a).localeCompare(fullName(b));
    } else if (key === "role") {
      cmp = ROLE_RANK[a.role] - ROLE_RANK[b.role];
    } else {
      cmp = a.joinedAt - b.joinedAt;
    }
    // Stable tiebreaker so equal keys keep a predictable order.
    if (cmp === 0) cmp = fullName(a).localeCompare(fullName(b));
    return cmp * factor;
  });
  return next;
}

export function visibleMembers(
  members: Member[],
  filters: MemberFilters,
  sortKey: MemberSortKey,
  sortDir: SortDir,
): Member[] {
  return sortMembers(filterMembers(members, filters), sortKey, sortDir);
}

export type Stats = {
  seatsUsed: number;
  seatLimit: number;
  admins: number;
  members: number;
  teams: number;
  total: number;
  invited: number;
  deactivated: number;
};

export function computeStats(
  members: Member[],
  teams: Team[],
  seatLimit: number = DEFAULT_SEAT_LIMIT,
): Stats {
  let admins = 0;
  let memberCount = 0;
  let invited = 0;
  let deactivated = 0;
  let active = 0;
  for (const m of members) {
    if (m.status === "deactivated") {
      deactivated += 1;
      continue;
    }
    if (m.status === "invited") invited += 1;
    if (m.status === "active") active += 1;
    if (isAdminRole(m.role)) admins += 1;
    else memberCount += 1;
  }
  return {
    seatsUsed: active + invited,
    seatLimit,
    admins,
    members: memberCount,
    teams: teams.length,
    total: members.length,
    invited,
    deactivated,
  };
}
