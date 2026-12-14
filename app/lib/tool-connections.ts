import type { ToolConnectionEntry } from "~/lib/agents.server";

/**
 * Client-safe logic for org tool/MCP connections, used by the /connections page.
 */

/** Result of a connect/disconnect submit (page action or resource route). */
export type ConnectionsActionData =
  | { ok: true; intent: "connect"; authorizeUrl?: string; provider: string }
  | { ok: true; intent: "disconnect"; provider: string }
  | { ok: false; error: string };

/** Platform-key providers connect via POST with org-provided credentials. */
export function isPlatformKeyProvider(entry: ToolConnectionEntry): boolean {
  return entry.auth_mode === "platform_key";
}

export function isOAuthProvider(entry: ToolConnectionEntry): boolean {
  return entry.auth_mode === "oauth";
}

export function hasScopeChoices(entry: ToolConnectionEntry): boolean {
  return entry.scope_options.length > 1;
}

/** Union of every OAuth scope across the provider's consent options, deduped. */
export function allProviderScopes(entry: ToolConnectionEntry): string[] {
  return [...new Set(entry.scope_options.flatMap((option) => option.scopes))];
}

export type ParsedConnectCredentials =
  | { ok: true; credentials: Record<string, string> }
  | { ok: false; error: string };

/**
 * Parse a platform-key connect submit. Multi-field credentials ride a JSON blob
 * keyed by the provider's declared credential_fields; the legacy `api_key`
 * field is honored only when the blob carries nothing.
 */
export function parseConnectCredentials(
  rawCredentials: string,
  legacyApiKey: string,
): ParsedConnectCredentials {
  let credentials: Record<string, string> = {};
  if (rawCredentials) {
    try {
      const parsed: unknown = JSON.parse(rawCredentials);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        credentials = Object.fromEntries(
          Object.entries(parsed as Record<string, unknown>).map(([key, value]) => [
            key,
            String(value ?? "").trim(),
          ]),
        );
      }
    } catch {
      return { ok: false, error: "Invalid credential payload." };
    }
  }
  const trimmedLegacyKey = legacyApiKey.trim();
  if (trimmedLegacyKey && Object.keys(credentials).length === 0) {
    credentials = { api_key: trimmedLegacyKey };
  }
  if (!Object.values(credentials).some((value) => value)) {
    return { ok: false, error: "Credentials are required." };
  }
  return { ok: true, credentials };
}
