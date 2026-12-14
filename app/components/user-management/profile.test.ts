import { describe, it, expect } from "vitest";
import type { Member, Team } from "./types";
import { profileAffiliation, profileHeaderTitle } from "./profile";

const TEAMS: Team[] = [
  { id: "t-eng", name: "Engineering", createdAt: 1 },
  { id: "t-design", name: "Design", createdAt: 2 },
  { id: "t-gtm", name: "Go-to-Market", createdAt: 3 },
];

const member = (over: Partial<Member>): Member => ({
  id: "m1",
  firstName: "Jane",
  lastName: "Doe",
  email: "jane@acme.com",
  role: "member",
  status: "active",
  teamIds: [],
  joinedAt: 0,
  ...over,
});

describe("profileAffiliation", () => {
  it("pairs each team the member belongs to with its own team role", () => {
    const a = profileAffiliation(
      member({
        teamIds: ["t-eng", "t-design"],
        teamRoles: { "t-eng": "admin", "t-design": "member" },
      }),
      TEAMS,
      "Acme",
    );
    expect(a.teams.map((t) => [t.team.name, t.role])).toEqual([
      ["Engineering", "admin"],
      ["Design", "member"],
    ]);
  });

  it("defaults a team's role to member when no explicit team role is set", () => {
    const a = profileAffiliation(member({ teamIds: ["t-design"] }), TEAMS, "Acme");
    expect(a.teams).toEqual([{ team: TEAMS[1], role: "member" }]);
  });

  it("orders teams admin-first, then alphabetically by name", () => {
    const a = profileAffiliation(
      member({
        teamIds: ["t-gtm", "t-design", "t-eng"],
        teamRoles: { "t-eng": "admin", "t-gtm": "admin", "t-design": "member" },
      }),
      TEAMS,
      "Acme",
    );
    expect(a.teams.map((t) => t.team.name)).toEqual([
      "Engineering",
      "Go-to-Market",
      "Design",
    ]);
  });

  it("ignores team ids with no matching team", () => {
    const a = profileAffiliation(member({ teamIds: ["t-eng", "t-ghost"] }), TEAMS, "Acme");
    expect(a.teams.map((t) => t.team.id)).toEqual(["t-eng"]);
  });

  it("exposes the job role when set and null when blank or unset", () => {
    expect(profileAffiliation(member({ jobTitle: "Engineer" }), TEAMS, "Acme").jobTitle).toBe(
      "Engineer",
    );
    expect(profileAffiliation(member({}), TEAMS, "Acme").jobTitle).toBeNull();
    expect(profileAffiliation(member({ jobTitle: "   " }), TEAMS, "Acme").jobTitle).toBeNull();
  });
});

describe("profileHeaderTitle", () => {
  it.each([
    ["Engineer", "Jane Doe, Engineer"],
    [null, "Jane Doe"],
  ])("job role %s → %s", (role, expected) => {
    expect(profileHeaderTitle("Jane Doe", role)).toBe(expected);
  });
});
