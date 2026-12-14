import { describe, it, expect } from "vitest";
import type { Member, Team } from "./types";
import { filterMembers, sortMembers, computeStats, isAdminRole } from "./selectors";
import { isProtected } from "./helpers";

const TEAMS: Team[] = [
  { id: "t1", name: "Team One", createdAt: 1 },
  { id: "t2", name: "Team Two", createdAt: 2 },
];

const m = (over: Partial<Member> & Pick<Member, "id" | "firstName" | "role" | "status">): Member => ({
  lastName: "Test",
  email: `${over.firstName.toLowerCase()}@acme.com`,
  teamIds: [],
  joinedAt: 0,
  ...over,
});

const MEMBERS: Member[] = [
  m({ id: "zoe", firstName: "Zoe", role: "owner", status: "active", teamIds: ["t1"], joinedAt: 50 }),
  m({ id: "yan", firstName: "Yan", role: "admin", status: "active", teamIds: ["t1", "t2"], joinedAt: 10 }),
  m({ id: "amy", firstName: "Amy", role: "member", status: "active", teamIds: ["t2"], joinedAt: 30 }),
  m({ id: "bob", firstName: "Bob", role: "member", status: "invited", teamIds: [], joinedAt: 40 }),
  m({ id: "cas", firstName: "Cas", role: "member", status: "deactivated", teamIds: ["t2"], joinedAt: 20 }),
];

const ids = (list: Member[]) => list.map((x) => x.id);
const ALL = { search: "", role: "all", status: "all", team: "all" } as const;

describe("filterMembers", () => {
  it.each([
    ["name, case-insensitive", { search: "AMY" }, ["amy"]],
    ["email", { search: "yan@acme" }, ["yan"]],
    ["exact role", { role: "member" }, ["amy", "bob", "cas"]],
    ["status", { status: "invited" }, ["bob"]],
    ["team membership", { team: "t2" }, ["yan", "amy", "cas"]],
    ["nothing", {}, ["zoe", "yan", "amy", "bob", "cas"]],
  ] as const)("filters by %s", (_label, filter, expected) => {
    expect(ids(filterMembers(MEMBERS, { ...ALL, ...filter }))).toEqual(expected);
  });
});

describe("sortMembers", () => {
  it("sorts by name ascending and descending", () => {
    expect(ids(sortMembers(MEMBERS, "name", "asc"))).toEqual(["amy", "bob", "cas", "yan", "zoe"]);
    expect(ids(sortMembers(MEMBERS, "name", "desc"))).toEqual(["zoe", "yan", "cas", "bob", "amy"]);
  });
  it("sorts by role rank (owner → admin → member) with name tiebreak", () => {
    expect(ids(sortMembers(MEMBERS, "role", "asc"))).toEqual(["zoe", "yan", "amy", "bob", "cas"]);
  });
  it("sorts by joined date", () => {
    expect(ids(sortMembers(MEMBERS, "joined", "asc"))).toEqual(["yan", "cas", "amy", "bob", "zoe"]);
  });
  it("does not mutate the input array", () => {
    const before = ids(MEMBERS);
    sortMembers(MEMBERS, "joined", "desc");
    expect(ids(MEMBERS)).toEqual(before);
  });
});

describe("computeStats", () => {
  it("counts seats, admins, members, and teams (deactivated excluded from seats)", () => {
    const s = computeStats(MEMBERS, TEAMS, 40);
    expect(s).toMatchObject({
      seatsUsed: 4, // 3 active + 1 invited; deactivated excluded
      seatLimit: 40,
      admins: 2, // owner + admin, active
      members: 2, // role member, non-deactivated (amy, bob)
      teams: 2,
      total: 5,
      invited: 1,
      deactivated: 1,
    });
  });
});

describe("owner protection", () => {
  it.each([
    ["owner", true, true],
    ["admin", false, true],
    ["member", false, false],
  ] as const)("%s: protected=%s, admin=%s", (role, protectedRole, admin) => {
    expect(isProtected(MEMBERS.find((x) => x.role === role)!)).toBe(protectedRole);
    expect(isAdminRole(role)).toBe(admin);
  });
});
