import { expect, it } from "vitest";
import { chatScopeForRequest } from "./resource-visibility";

const teams = ["team-a", "team-b"];

it.each([
  ["team_level", true, { visibility: "team_level", teamIds: teams }],
  ["team_level", false, { visibility: "personal", teamIds: teams }],
  ["personal", true, { visibility: "personal", teamIds: teams }],
  ["org_level", false, { visibility: "org_level", teamIds: [] }],
] as const)("%s with allTeamMembers=%s → %j", (visibility, allTeamMembers, expected) => {
  expect(chatScopeForRequest({ visibility, selectedTeamIds: teams, allTeamMembers })).toEqual(expected);
});
