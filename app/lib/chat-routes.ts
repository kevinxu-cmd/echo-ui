/**
 * Every link into the chat page and the runs section goes through here, so the
 * URL shapes (`/chat`, `/chat/:chatId`, `/runs`, `/runs/:runId`, `/logs/:chatId`,
 * `?source=kind:id`) have one owner.
 * Import-free on purpose: safe from loaders, components and tests alike.
 *
 * Renamed from `deployment-routes.ts` when the "deployments" URL concept was
 * retired with the nav item (spec ai/FE/nav-runs-search-spec.md section 4.5).
 */

export type SourceKind = "agent" | "workflow";

export type SourceRef = { kind: SourceKind; id: string };

const SOURCE_KINDS: readonly SourceKind[] = ["agent", "workflow"];

export function chatHref(): string {
  return "/chat";
}

export function threadHref(chatId: string): string {
  return `/chat/${encodeURIComponent(chatId)}`;
}

export function auditLogHref(chatId: string): string {
  return `/audit-logs/chats/${encodeURIComponent(chatId)}`;
}

export function runsHref(): string {
  return "/runs";
}

export function runHref(runId: string): string {
  return `/runs/${encodeURIComponent(runId)}`;
}

/** Shared by `chatIdFromPath` and `runIdFromPath`: nothing nests under either. */
function singleSegmentUnder(pathname: string, base: string): string | null {
  const path = pathname.split(/[?#]/)[0] ?? "";
  const prefix = `${base}/`;
  if (!path.startsWith(prefix)) return null;
  const [segment, ...rest] = path.slice(prefix.length).split("/").filter(Boolean);
  if (!segment || rest.length > 0) return null;
  try {
    return decodeURIComponent(segment);
  } catch {
    // A hand-typed URL can carry a broken escape; the raw segment still beats
    // throwing inside a render.
    return segment;
  }
}

/** Inverse of {@link threadHref}: the thread id a pathname points at, or null. */
export function chatIdFromPath(pathname: string): string | null {
  return singleSegmentUnder(pathname, chatHref());
}

/** Inverse of {@link runHref}. */
export function runIdFromPath(pathname: string): string | null {
  return singleSegmentUnder(pathname, runsHref());
}

export function sourceParam(kind: SourceKind, id: string): string {
  return `${kind}:${id}`;
}

export function parseSourceParam(value: string | null): SourceRef | null {
  if (!value) return null;
  const separator = value.indexOf(":");
  if (separator <= 0) return null;
  const kind = value.slice(0, separator);
  const id = value.slice(separator + 1);
  if (!id) return null;
  if (!SOURCE_KINDS.includes(kind as SourceKind)) return null;
  return { kind: kind as SourceKind, id };
}

export function withSource(kind: SourceKind, id: string): string {
  const search = new URLSearchParams({ source: sourceParam(kind, id) });
  return `${chatHref()}?${search.toString()}`;
}
