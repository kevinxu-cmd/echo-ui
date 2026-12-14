import { describe, expect, it } from "vitest";
import type { ToolConnectionEntry } from "~/lib/agents.server";
import {
  allProviderScopes,
  parseConnectCredentials,
} from "./tool-connections";

function makeEntry(overrides: Partial<ToolConnectionEntry> = {}): ToolConnectionEntry {
  return {
    provider: "google_calendar",
    name: "Google Calendar",
    connected: false,
    configured: true,
    auth_mode: "oauth",
    category: "integration",
    credential_fields: [],
    scope_options: [],
    tools: [],
    auth_actions: [],
    actions: [],
    ...overrides,
  };
}

describe("allProviderScopes", () => {
  it("unions and dedupes scopes across options, preserving first-seen order", () => {
    expect(allProviderScopes(makeEntry())).toEqual([]);
    const entry = makeEntry({
      scope_options: [
        { crudl: "read", label: "Read", description: "", scopes: ["s.read", "s.meta"], default: true },
        { crudl: "create", label: "Create", description: "", scopes: ["s.write", "s.meta"], default: false },
      ],
    });
    expect(allProviderScopes(entry)).toEqual(["s.read", "s.meta", "s.write"]);
  });

});

describe("parseConnectCredentials", () => {
  const required = { ok: false, error: "Credentials are required." };
  it.each([
    ["trims blob values", JSON.stringify({ api_key: "  key-123  ", region: "us " }), "", { ok: true, credentials: { api_key: "key-123", region: "us" } }],
    ["coerces non-strings, null to empty", JSON.stringify({ port: 8080, token: null }), "", { ok: true, credentials: { port: "8080", token: "" } }],
    ["rejects malformed JSON", "{not json", "", { ok: false, error: "Invalid credential payload." }],
    ["non-object blob falls back to legacy key", JSON.stringify(["a"]), " legacy ", { ok: true, credentials: { api_key: "legacy" } }],
    ["blob wins over legacy key", JSON.stringify({ api_key: "blob" }), "legacy", { ok: true, credentials: { api_key: "blob" } }],
    ["nothing given", "", "", required],
    ["only blank values", JSON.stringify({ api_key: "   " }), "", required],
  ])("%s", (_name, blob, legacy, expected) => {
    expect(parseConnectCredentials(blob, legacy)).toEqual(expected);
  });
});
