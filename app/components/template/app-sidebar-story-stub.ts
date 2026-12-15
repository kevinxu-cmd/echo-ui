// Answers the requests the app sidebar makes on mount (the org name, and global search's
// prefetch of recent items), for its stories.
let stubbed = false;

export function stubOrgName() {
  if (stubbed || typeof window === "undefined") return;
  stubbed = true;
  const original = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/entity/org") return Promise.resolve(Response.json({ ok: true, data: { org_name: "Northwind" } }));
    if (url.startsWith("/api/search")) return Promise.resolve(Response.json({ q: "", sources: {} }));
    return original(input as RequestInfo, init);
  }) as typeof window.fetch;
}

export const STORY_USER = { firstName: "Sam", lastName: "Rivera", email: "sam@northwind.io" };
