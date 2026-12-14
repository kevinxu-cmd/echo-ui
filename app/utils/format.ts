import { formatDistanceToNowStrict } from "date-fns";

export function displayName(user: { firstName?: string; lastName?: string; email?: string }): string {
  return [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email || "You";
}

export function formatShortDate(ts: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone }).format(new Date(ts));
}

/** "2 minutes ago", "3 days ago"; the rail's second line. */
export function formatRelativeTime(ts: number): string {
  return formatDistanceToNowStrict(ts, { addSuffix: true });
}

export function formatEditedDate(ts: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone,
  }).format(new Date(ts));
}

/** "Nov 8, 3:42 PM": a short date that still tells two publishes on one day apart. */
export function formatShortDateTime(ts: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(ts));
}

/** "Nov 8, 2026, 3:42 PM": a date a person can tell apart from the same day's other publishes. */
export function formatDateTime(ts: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(ts));
}

export function formatCompactTokens(value: number): string {
  if (!Number.isFinite(value) || value < 1000) return String(Math.max(0, Math.trunc(value) || 0));
  const thousands = value / 1000;
  if (Math.round(thousands) < 1000) {
    return `${thousands.toFixed(value < 10_000 ? 1 : 0).replace(/\.0$/, "")}k`;
  }
  return `${(value / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
}
