// An organization's people and teams, shared by the user-management stories.
import type { Member, Team } from "./types";

const DAY = 86_400_000;

export const STORY_TEAMS: Team[] = [
  { id: "t1", name: "Customer Success", createdAt: Date.now() - 120 * DAY },
  { id: "t2", name: "Platform", createdAt: Date.now() - 90 * DAY },
];

function member(id: string, firstName: string, lastName: string, over: Partial<Member> = {}): Member {
  return {
    id,
    firstName,
    lastName,
    email: `${firstName.toLowerCase()}@northwind.io`,
    role: "member",
    status: "active",
    teamIds: [],
    joinedAt: Date.now() - 74 * DAY,
    ...over,
  };
}

export const STORY_MEMBERS: Member[] = [
  member("u1", "Sam", "Rivera", { role: "admin" }),
  member("u2", "Ada", "Lovelace", { teamIds: ["t1"] }),
  member("u3", "Grace", "Hopper", { teamIds: ["t1", "t2"] }),
  member("u6", "Edsger", "Dijkstra", { teamIds: ["t2"] }),
  member("u7", "Barbara", "Liskov"),
];

let apiKeysStubbed = false;

/** The member dialog lists the person's API keys from the server; this answers for it. */
export function stubApiKeys() {
  if (apiKeysStubbed || typeof window === "undefined") return;
  apiKeysStubbed = true;
  const original = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).startsWith("/api/api-keys/")) return original(input as RequestInfo, init);
    return Promise.resolve(
      Response.json({
        ok: true,
        data: {
          items: [
            { id: "k1", name: "Notebook sync", key_prefix: "em_live_4f2a", created_at: new Date().toISOString(), last_used_at: null },
          ],
        },
      }),
    );
  }) as typeof window.fetch;
}
