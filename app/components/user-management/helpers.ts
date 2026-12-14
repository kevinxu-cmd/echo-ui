/**
 * Pure display helpers for User Management. No React, no side effects — safe to
 * unit-test and to call from render.
 */
import type { Member, MemberStatus, Role } from "./types";

export function fullName(m: Pick<Member, "firstName" | "lastName">): string {
  return [m.firstName, m.lastName].filter(Boolean).join(" ").trim();
}

export function initials(m: Pick<Member, "firstName" | "lastName" | "email">): string {
  const a = m.firstName?.trim()?.[0];
  const b = m.lastName?.trim()?.[0];
  if (a && b) return (a + b).toUpperCase();
  if (a) return a.toUpperCase();
  const e = m.email?.trim();
  return (e?.slice(0, 2) || "?").toUpperCase();
}

/** Translation key for each role's display name. */
export const ROLE_LABEL_KEY: Record<Role, string> = {
  owner: "userManagement.roleOwner",
  admin: "userManagement.roleAdmin",
  member: "userManagement.roleMember",
};

/** Translation key for each status's display name. */
export const STATUS_LABEL_KEY: Record<MemberStatus, string> = {
  active: "userManagement.statusActive",
  invited: "userManagement.statusInvited",
  deactivated: "userManagement.statusDeactivated",
};

/** Owner is protected: never demoted, deactivated, removed, or bulk-selected. */
export function isProtected(m: Member): boolean {
  return m.role === "owner";
}

export const PW_RULES = [
  { labelKey: "userManagement.pwRuleLength", test: (v: string) => v.length >= 10 },
  { labelKey: "userManagement.pwRuleUpper", test: (v: string) => /[A-Z]/.test(v) },
  { labelKey: "userManagement.pwRuleLower", test: (v: string) => /[a-z]/.test(v) },
  { labelKey: "userManagement.pwRuleDigit", test: (v: string) => /\d/.test(v) },
  { labelKey: "userManagement.pwRuleSpecial", test: (v: string) => /[^A-Za-z0-9]/.test(v) },
] as const;

export function isPasswordValid(pw: string): boolean {
  return PW_RULES.every((r) => r.test(pw));
}
