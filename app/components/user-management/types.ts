/**
 * User Management — domain types.
 *
 * Frontend-first: these mirror the shape we expect once the feature is wired to
 * Convex (organizations / organizationMembers + a future teams table). Keeping
 * them here means the swap-to-backend later only touches `use-user-management`.
 */

export type Role = "owner" | "admin" | "member";

/**
 * Team-scoped role. Unlike the workspace `Role`, teams have no owner — a person is
 * either an admin or a member of each team they belong to, independent of their
 * workspace role and of their role in any other team.
 */
export type TeamRole = "admin" | "member";

export type MemberStatus = "active" | "invited" | "deactivated";

export type MemberSortKey = "name" | "role" | "joined";

export type SortDir = "asc" | "desc";

export type Member = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  status: MemberStatus;
  teamIds: string[];
  /**
   * Team-scoped role per team this member belongs to, keyed by team id. Optional
   * and additive over `teamIds` (which stays the source of truth for membership):
   * a team present in `teamIds` but absent here is treated as a plain `member`.
   */
  teamRoles?: Record<string, TeamRole>;
  /**
   * Job role for identity/display only (e.g. "Engineer") — one value per person,
   * carries no permissions, never varies by team. Optional; absent until set.
   */
  jobTitle?: string;
  /** Epoch ms. */
  joinedAt: number;
};

export type Team = {
  id: string;
  name: string;
  /** Epoch ms. */
  createdAt: number;
};

export type CurrentUser = { id: string; role: Role };

/** One row of the invite dialog. */
export type InviteDraft = { email: string; password: string; role: Role; teamId: string | null; teamRole: TeamRole };

/** Selectable assignable roles (Owner is singular and transfer is out of scope). */
export const ASSIGNABLE_ROLES: Role[] = ["admin", "member"];

/** Sort rank so Owner → Admin → Member is a stable, meaningful order. */
export const ROLE_RANK: Record<Role, number> = { owner: 0, admin: 1, member: 2 };

export const DEFAULT_SEAT_LIMIT = 5;
