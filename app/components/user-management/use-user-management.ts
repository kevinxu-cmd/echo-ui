import { useCallback, useMemo, useRef, useState } from "react";
import type {
  InviteDraft,
  Member,
  MemberSortKey,
  Role,
  SortDir,
  Team,
  TeamRole,
} from "./types";
import { DEFAULT_SEAT_LIMIT } from "./types";
import { isProtected } from "./helpers";
import {
  computeStats,
  visibleMembers,
  type RoleFilter,
  type StatusFilter,
  type TeamFilter,
} from "./selectors";
import {
  mapMember,
  mapTeam,
  nameFromEmail,
  type BackendMemberList,
  type BackendTeamList,
} from "~/lib/entity-mappers";

export type UserManagementTab = "members" | "teams";

function defaultDirForKey(key: MemberSortKey): SortDir {
  return key === "joined" ? "desc" : "asc";
}

export function nextSort(
  current: { key: MemberSortKey; dir: SortDir },
  clicked: MemberSortKey,
): { key: MemberSortKey; dir: SortDir } {
  if (current.key === clicked) {
    return { key: clicked, dir: current.dir === "asc" ? "desc" : "asc" };
  }
  return { key: clicked, dir: defaultDirForKey(clicked) };
}

type ApiResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

async function apiFetch<T = unknown>(
  url: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      ...init,
    });
    const body = await res.json();
    if (body && typeof body === "object" && "ok" in body) return body as ApiResult<T>;
    if (res.ok) return { ok: true, data: body as T };
    const raw = (body as { detail?: unknown } | null)?.detail;
    let detail: string;
    if (typeof raw === "string") {
      detail = raw;
    } else if (Array.isArray(raw) && raw.length > 0) {
      detail = raw.map((e: { msg?: string }) => e.msg).filter(Boolean).join("; ") || "Request failed";
    } else {
      detail = (body as { error?: string } | null)?.error ?? "Request failed";
    }
    return { ok: false, error: detail };
  } catch {
    return { ok: false, error: "Network error" };
  }
}

export function useUserManagement(initial?: { members?: Member[]; teams?: Team[] }) {
  const [members, setMembers] = useState<Member[]>(initial?.members ?? []);
  const [teams, setTeams] = useState<Team[]>(initial?.teams ?? []);
  const [seatLimit, setSeatLimit] = useState(DEFAULT_SEAT_LIMIT);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<UserManagementTab>("members");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [teamFilter, setTeamFilter] = useState<TeamFilter>("all");
  const [sortKey, setSortKey] = useState<MemberSortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const loadedRef = useRef(false);

  const filters = useMemo(
    () => ({ search, role: roleFilter, status: statusFilter, team: teamFilter }),
    [search, roleFilter, statusFilter, teamFilter],
  );

  const visible = useMemo(
    () => visibleMembers(members, filters, sortKey, sortDir),
    [members, filters, sortKey, sortDir],
  );

  const stats = useMemo(
    () => computeStats(members, teams, seatLimit),
    [members, teams, seatLimit],
  );

  const teamsById = useMemo(() => {
    const map = new Map<string, Team>();
    for (const t of teams) map.set(t.id, t);
    return map;
  }, [teams]);

  const membersByTeam = useMemo(() => {
    const map = new Map<string, Member[]>();
    for (const t of teams) map.set(t.id, []);
    for (const m of members) {
      for (const tid of m.teamIds) map.get(tid)?.push(m);
    }
    return map;
  }, [teams, members]);

  const selectableVisibleIds = useMemo(
    () => visible.filter((m) => !isProtected(m)).map((m) => m.id),
    [visible],
  );

  // ---- data loading -------------------------------------------------------
  const load = useCallback(async () => {
    if (loadedRef.current) return;
    setLoading(true);
    setError(null);
    try {
      const [membersRes, teamsRes] = await Promise.all([
        apiFetch<BackendMemberList>("/api/entity/members"),
        apiFetch<BackendTeamList>("/api/entity/teams"),
      ]);
      let firstError: string | null = null;
      if (membersRes.ok) {
        setMembers(membersRes.data.items.map(mapMember));
        setSeatLimit(membersRes.data.member_limit);
      } else {
        firstError = membersRes.error;
      }
      if (teamsRes.ok) {
        setTeams(teamsRes.data.items.map(mapTeam));
      } else {
        firstError ??= teamsRes.error;
      }
      if (firstError) {
        setError(firstError);
      } else {
        loadedRef.current = true;
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const reload = useCallback(async () => {
    loadedRef.current = false;
    await load();
  }, [load]);

  // ---- sorting ----------------------------------------------------------
  const toggleSort = useCallback(
    (key: MemberSortKey) => {
      const next = nextSort({ key: sortKey, dir: sortDir }, key);
      setSortKey(next.key);
      setSortDir(next.dir);
    },
    [sortKey, sortDir],
  );

  // ---- selection --------------------------------------------------------
  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

  const allVisibleSelected =
    selectableVisibleIds.length > 0 &&
    selectableVisibleIds.every((id) => selectedIds.has(id));

  const toggleSelectAllVisible = useCallback(() => {
    setSelectedIds((prev) => {
      const everySelected =
        selectableVisibleIds.length > 0 &&
        selectableVisibleIds.every((id) => prev.has(id));
      if (everySelected) {
        const next = new Set(prev);
        for (const id of selectableVisibleIds) next.delete(id);
        return next;
      }
      const next = new Set(prev);
      for (const id of selectableVisibleIds) next.add(id);
      return next;
    });
  }, [selectableVisibleIds]);

  // ---- member ops -------------------------------------------------------
  const inviteMembers = useCallback(
    async (drafts: InviteDraft[]): Promise<{ added: number; error?: string }> => {
      let added = 0;
      for (const d of drafts) {
        const email = d.email.trim().toLowerCase();
        if (!email) continue;
        const isAdmin = d.role === "admin";
        const res = await apiFetch("/api/entity/members", {
          method: "POST",
          body: JSON.stringify({
            email,
            password: d.password,
            is_admin: isAdmin,
            team_id: isAdmin ? null : d.teamId || null,
            is_team_admin: isAdmin ? false : d.teamRole === "admin",
          }),
        });
        if (res.ok) {
          const data = res.data as {
            user_id: string;
            email: string;
            display_name: string | null;
            is_org_admin: boolean;
            team_id: string | null;
          };
          const { firstName, lastName } = nameFromEmail(data.email);
          const teamIds = data.team_id ? [data.team_id] : [];
          const teamRoles: Record<string, TeamRole> = {};
          if (data.team_id && d.teamRole) {
            teamRoles[data.team_id] = d.teamRole;
          }
          const member: Member = {
            id: data.user_id,
            firstName: data.display_name ? data.display_name.split(" ")[0] ?? firstName : firstName,
            lastName: data.display_name ? data.display_name.split(" ").slice(1).join(" ") || lastName : lastName,
            email: data.email,
            role: data.is_org_admin ? "admin" : "member",
            status: "active",
            teamIds,
            teamRoles,
            joinedAt: Date.now(),
          };
          setMembers((prev) => [...prev, member]);
          added += 1;
        } else {
          return { added, error: res.error };
        }
      }
      return { added };
    },
    [],
  );

  const setRole = useCallback(async (id: string, role: Role): Promise<string | null> => {
    if (role === "owner") return null;
    const res = await apiFetch(`/api/entity/members/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_org_admin: role === "admin" }),
    });
    if (!res.ok) return res.error;
    setMembers((prev) =>
      prev.map((m) => {
        if (m.id !== id || isProtected(m)) return m;
        if (role === "admin") return { ...m, role, teamIds: [], teamRoles: {} };
        return { ...m, role };
      }),
    );
    return null;
  }, []);

  const setMemberTeams = useCallback((id: string, teamIds: string[]) => {
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, teamIds: [...new Set(teamIds)] } : m)),
    );
  }, []);

  const assignToTeam = useCallback(
    async (memberId: string, teamId: string): Promise<string | null> => {
      const res = await apiFetch(`/api/entity/teams/${teamId}/members/${memberId}`, {
        method: "PUT",
      });
      if (!res.ok) return res.error;
      setMembers((prev) =>
        prev.map((m) =>
          m.id === memberId && !m.teamIds.includes(teamId)
            ? { ...m, teamIds: [...m.teamIds, teamId] }
            : m,
        ),
      );
      return null;
    },
    [],
  );

  const unassignFromTeam = useCallback(
    async (memberId: string, teamId: string): Promise<string | null> => {
      const res = await apiFetch(`/api/entity/teams/${teamId}/members/${memberId}`, {
        method: "DELETE",
      });
      if (!res.ok) return res.error;
      setMembers((prev) =>
        prev.map((m) =>
          m.id === memberId
            ? { ...m, teamIds: m.teamIds.filter((t) => t !== teamId) }
            : m,
        ),
      );
      return null;
    },
    [],
  );

  const setTeamRole = useCallback(
    async (memberId: string, teamId: string, role: TeamRole): Promise<string | null> => {
      const res = await apiFetch(`/api/entity/teams/${teamId}/members/${memberId}`, {
        method: "PATCH",
        body: JSON.stringify({ is_team_admin: role === "admin" }),
      });
      if (!res.ok) return res.error;
      setMembers((prev) =>
        prev.map((m) =>
          m.id === memberId
            ? { ...m, teamRoles: { ...m.teamRoles, [teamId]: role } }
            : m,
        ),
      );
      return null;
    },
    [],
  );

  const resetPassword = useCallback(
    async (id: string, newPassword: string): Promise<string | null> => {
      const res = await apiFetch(`/api/entity/members/${id}`, {
        method: "POST",
        body: JSON.stringify({ action: "reset-password", new_password: newPassword }),
      });
      if (!res.ok) return res.error;
      return null;
    },
    [],
  );

  const deactivate = useCallback(async (id: string): Promise<string | null> => {
    const res = await apiFetch(`/api/entity/members/${id}`, {
      method: "POST",
      body: JSON.stringify({ action: "disable" }),
    });
    if (!res.ok) return res.error;
    setMembers((prev) =>
      prev.map((m) =>
        m.id === id && !isProtected(m) ? { ...m, status: "deactivated" as const } : m,
      ),
    );
    return null;
  }, []);

  const reactivate = useCallback(async (id: string): Promise<string | null> => {
    const res = await apiFetch(`/api/entity/members/${id}`, {
      method: "POST",
      body: JSON.stringify({ action: "reactivate" }),
    });
    if (!res.ok) return res.error;
    setMembers((prev) =>
      prev.map((m) =>
        m.id === id && !isProtected(m) ? { ...m, status: "active" as const } : m,
      ),
    );
    return null;
  }, []);

  const removeMembers = useCallback(async (ids: Set<string> | string): Promise<string | null> => {
    const idSet = typeof ids === "string" ? new Set([ids]) : ids;
    for (const id of idSet) {
      const res = await apiFetch(`/api/entity/members/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) return res.error;
    }
    setMembers((prev) => prev.filter((m) => isProtected(m) || !idSet.has(m.id)));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of idSet) next.delete(id);
      return next;
    });
    return null;
  }, []);

  const bulkSetRole = useCallback(async (ids: Set<string>, role: Role): Promise<string | null> => {
    if (role === "owner") return null;
    for (const id of ids) {
      const res = await apiFetch(`/api/entity/members/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_org_admin: role === "admin" }),
      });
      if (!res.ok) return res.error;
    }
    setMembers((prev) =>
      prev.map((m) => {
        if (!ids.has(m.id) || isProtected(m)) return m;
        if (role === "admin") return { ...m, role, teamIds: [], teamRoles: {} };
        return { ...m, role };
      }),
    );
    return null;
  }, []);

  // ---- team ops ---------------------------------------------------------
  const createTeam = useCallback(
    async (input: { name: string; memberIds?: string[] }): Promise<{ id: string | null; error?: string }> => {
      const res = await apiFetch<{ id: string; name: string; created_at: string }>(
        "/api/entity/teams",
        { method: "POST", body: JSON.stringify({ name: input.name.trim() }) },
      );
      if (!res.ok) return { id: null, error: res.error };

      const team: Team = {
        id: res.data.id,
        name: res.data.name,
        createdAt: new Date(res.data.created_at).getTime(),
      };
      setTeams((prev) => [...prev, team]);

      const memberIds = input.memberIds ?? [];
      for (const memberId of memberIds) {
        await apiFetch(`/api/entity/teams/${team.id}/members/${memberId}`, {
          method: "PUT",
        });
      }
      if (memberIds.length > 0) {
        const memberSet = new Set(memberIds);
        setMembers((prev) =>
          prev.map((m) =>
            memberSet.has(m.id) && !m.teamIds.includes(team.id)
              ? { ...m, teamIds: [...m.teamIds, team.id] }
              : m,
          ),
        );
      }

      return { id: team.id };
    },
    [],
  );

  const deleteTeam = useCallback(
    async (teamId: string): Promise<string | null> => {
      const res = await apiFetch(`/api/entity/teams/${teamId}`, {
        method: "DELETE",
      });
      if (!res.ok) return res.error;
      setTeams((prev) => prev.filter((t) => t.id !== teamId));
      setMembers((prev) =>
        prev.map((m) =>
          m.teamIds.includes(teamId)
            ? { ...m, teamIds: m.teamIds.filter((t) => t !== teamId) }
            : m,
        ),
      );
      if (teamFilter === teamId) setTeamFilter("all");
      return null;
    },
    [teamFilter],
  );

  const updateTeam = useCallback(
    (teamId: string, patch: { name?: string }) => {
      setTeams((prev) =>
        prev.map((t) =>
          t.id === teamId
            ? {
                ...t,
                name: patch.name !== undefined ? patch.name.trim() || t.name : t.name,
              }
            : t,
        ),
      );
    },
    [],
  );

  return {
    // data
    members,
    teams,
    teamsById,
    membersByTeam,
    visible,
    stats,
    selectableVisibleIds,
    seatLimit,
    loading,
    error,
    // data ops
    load,
    reload,
    // ui state
    tab,
    search,
    roleFilter,
    statusFilter,
    teamFilter,
    sortKey,
    sortDir,
    selectedIds,
    allVisibleSelected,
    // ui setters
    setTab,
    setSearch,
    setRoleFilter,
    setStatusFilter,
    setTeamFilter,
    toggleSort,
    toggleSelect,
    toggleSelectAllVisible,
    clearSelection,
    // member ops
    inviteMembers,
    setRole,
    setMemberTeams,
    assignToTeam,
    unassignFromTeam,
    setTeamRole,
    resetPassword,
    deactivate,
    reactivate,
    removeMembers,
    bulkSetRole,
    // team ops
    createTeam,
    deleteTeam,
    updateTeam,
  };
}

export type UserManagementController = ReturnType<typeof useUserManagement>;
