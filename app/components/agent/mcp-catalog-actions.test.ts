import { describe, expect, it } from "vitest";
import {
  applyConnectorConnectionState,
  buildCatalogItems,
  buildConnectorProviders,
  connectorMasterState,
  enabledActionCount,
  isActionChecked,
  masterState,
  toggleActionInList,
  toggleConnectorMaster,
  toggleMasterInList,
  visibleConnectorProviders,
  type McpToolItem,
} from "./mcp-catalog";
import type { ToolCatalogEntry, ToolConnectionEntry } from "~/lib/agents.server";

const gmail: McpToolItem = {
  id: "google_gmail",
  group: "integration",
  name: "Gmail",
  description: "",
  brandProvider: "google_gmail",
  requiresConfig: true,
  available: true,
  authKind: "oauth",
  connected: true,
  connectionProvider: "google_gmail",
  actions: [
    { id: "google_gmail.search_emails", label: "Search", description: "", crudl: "list", granted: true },
    { id: "google_gmail.get_email", label: "Read", description: "", crudl: "read", granted: true },
    { id: "google_gmail.create_draft", label: "Draft", description: "", crudl: "create", granted: true },
    { id: "google_gmail.send_email", label: "Send", description: "", crudl: "create", granted: false },
  ],
};

describe("gmail action selection", () => {
  it("counts only enabled action ids and reports partial", () => {
    const ids = ["google_gmail.search_emails", "google_gmail.get_email"];
    expect(isActionChecked(gmail, "google_gmail.get_email", ids)).toBe(true);
    expect(isActionChecked(gmail, "google_gmail.send_email", ids)).toBe(false);
    expect(masterState(gmail, ids)).toBe("partial");
    expect(enabledActionCount(gmail, ids)).toBe(2);
  });

  it.each([
    ["unchecking removes just that id", ["google_gmail.search_emails", "google_gmail.get_email"], ["google_gmail.search_emails"]],
    ["checking adds just that id", ["google_gmail.search_emails"], ["google_gmail.search_emails", "google_gmail.get_email"]],
  ])("toggleActionInList: %s", (_label, ids, expected) => {
    expect(toggleActionInList(gmail, "google_gmail.get_email", ids)).toEqual(expected);
  });

  it("master off enables every granted action but never an ungranted one", () => {
    expect(toggleMasterInList(gmail, []).sort()).toEqual(
      ["google_gmail.search_emails", "google_gmail.get_email", "google_gmail.create_draft"].sort(),
    );
  });

  it.each([
    ["partial", ["google_gmail.search_emails", "other_tool"], ["other_tool"]],
    [
      "on",
      ["google_gmail.search_emails", "google_gmail.get_email", "google_gmail.create_draft", "web_search"],
      ["web_search"],
    ],
  ])("master %s clears the tool and keeps other ids", (state, ids, expected) => {
    expect(masterState(gmail, ids)).toBe(state);
    expect(toggleMasterInList(gmail, ids)).toEqual(expected);
  });
});

// ── Connector helpers ───────────────────────────────────────────────────────────

function connectorItem(overrides: Partial<McpToolItem>): McpToolItem {
  return {
    id: "github.list_issues",
    group: "connector",
    name: "GitHub: list issues",
    description: "List issues in a repository.",
    requiresConfig: true,
    available: true,
    authKind: "fields",
    connected: false,
    connectionProvider: "github",
    actions: [],
    ...overrides,
  };
}

const connectorItems: McpToolItem[] = [
  connectorItem({}),
  connectorItem({
    id: "github.create_issue",
    name: "GitHub: create issue",
    description: "Create a new issue.",
  }),
  connectorItem({
    id: "slack.send_message",
    name: "Slack: send message",
    description: "Send a message to a channel.",
    available: false,
  }),
];

describe("buildConnectorProviders", () => {
  it("groups flat connector items by provider slug, sorted by display name", () => {
    const providers = buildConnectorProviders(connectorItems);
    expect(providers.map((p) => p.slug)).toEqual(["github", "slack"]);
    const github = providers[0];
    expect(github.name).toBe("GitHub");
    expect(github.available).toBe(true);
    expect(github.actions.map((a) => a.id)).toEqual(["github.list_issues", "github.create_issue"]);
    expect(github.actions[0].label).toBe("List issues");
    expect(github.actions[0].description).toBe("List issues in a repository.");
    // Org-backed actions start ungranted until connection state is applied.
    expect(github.actions.every((a) => a.granted === false)).toBe(true);
  });

  it("marks a provider unavailable when none of its actions are available", () => {
    const slack = buildConnectorProviders(connectorItems)[1];
    expect(slack.available).toBe(false);
    expect(slack.actions[0].available).toBe(false);
  });

  it("ignores non-connector items and tolerates names without a provider prefix", () => {
    expect(buildConnectorProviders([gmail])).toEqual([]);
    const [odd] = buildConnectorProviders([
      connectorItem({ id: "http.request", name: "fetch a url", connectionProvider: null }),
    ]);
    expect(odd.slug).toBe("http");
    expect(odd.name).toBe("Http");
    expect(odd.actions[0].label).toBe("Fetch a url");
    expect(odd.actions[0].granted).toBe(true);
  });
});

describe("applyConnectorConnectionState + visibility", () => {
  function connection(overrides: Partial<ToolConnectionEntry>): ToolConnectionEntry {
    return {
      provider: "google_gmail",
      name: "Gmail",
      connected: true,
      configured: true,
      auth_mode: "oauth",
      category: "integration",
      credential_fields: [],
      scope_options: [],
      tools: [],
      auth_actions: ["google_gmail.search_emails", "google_gmail.get_email"],
      actions: [
        {
          id: "google_gmail.search_emails",
          label: "Search",
          description: "",
          crudl: "list",
          granted: true,
        },
        {
          id: "google_gmail.get_email",
          label: "Read",
          description: "",
          crudl: "read",
          granted: true,
        },
        {
          id: "google_gmail.send_email",
          label: "Send",
          description: "",
          crudl: "create",
          granted: false,
        },
      ],
      ...overrides,
    };
  }

  const googleItems: McpToolItem[] = [
    connectorItem({
      id: "google_gmail.search_emails",
      name: "Gmail: search emails",
      connectionProvider: "google_gmail",
      connected: true,
    }),
    connectorItem({
      id: "google_gmail.get_email",
      name: "Gmail: get email",
      connectionProvider: "google_gmail",
      connected: true,
    }),
    connectorItem({
      id: "google_gmail.send_email",
      name: "Gmail: send email",
      connectionProvider: "google_gmail",
      connected: true,
    }),
    connectorItem({
      id: "google_docs.get_document",
      name: "Google Docs: get document",
      connectionProvider: "google_docs",
      connected: false,
    }),
    connectorItem({
      id: "http.request",
      name: "HTTP: request",
      connectionProvider: null,
      connected: false,
      requiresConfig: false,
      authKind: "none",
    }),
  ];

  it("grants only auth_actions for the connected Google service", () => {
    const providers = applyConnectorConnectionState(buildConnectorProviders(googleItems), [
      connection({}),
      connection({
        provider: "google_docs",
        name: "Google Docs",
        connected: false,
        auth_actions: [],
        actions: [],
      }),
    ]);
    const gmailProvider = providers.find((p) => p.slug === "google_gmail")!;
    const docs = providers.find((p) => p.slug === "google_docs")!;
    expect(gmailProvider.connected).toBe(true);
    expect(gmailProvider.actions.find((a) => a.id === "google_gmail.search_emails")?.granted).toBe(
      true,
    );
    expect(gmailProvider.actions.find((a) => a.id === "google_gmail.send_email")?.granted).toBe(
      false,
    );
    expect(docs.connected).toBe(false);
    expect(docs.actions.every((a) => a.granted === false)).toBe(true);
  });

  it("hides disconnected credential-backed providers unless already enabled", () => {
    const providers = applyConnectorConnectionState(buildConnectorProviders(googleItems), [
      connection({}),
      connection({
        provider: "google_docs",
        name: "Google Docs",
        connected: false,
        auth_actions: [],
        actions: [],
      }),
    ]);
    const visible = visibleConnectorProviders(providers, new Set());
    expect(visible.map((p) => p.slug).sort()).toEqual(["google_gmail", "http"]);

    const withStaleDocs = visibleConnectorProviders(
      providers,
      new Set(["google_docs.get_document"]),
    );
    expect(withStaleDocs.map((p) => p.slug).sort()).toEqual([
      "google_docs",
      "google_gmail",
      "http",
    ]);

    // Stale enable → master is partial so the owner can clear it.
    const docs = providers.find((p) => p.slug === "google_docs")!;
    expect(connectorMasterState(docs, ["google_docs.get_document"])).toBe("partial");
    expect(toggleConnectorMaster(docs, ["google_docs.get_document", "web_search"])).toEqual([
      "web_search",
    ]);
  });

  it("master toggle enables only granted Gmail actions, not Docs", () => {
    const providers = applyConnectorConnectionState(buildConnectorProviders(googleItems), [
      connection({}),
    ]);
    const gmailProvider = providers.find((p) => p.slug === "google_gmail")!;
    const next = toggleConnectorMaster(gmailProvider, []);
    expect(next.sort()).toEqual(
      ["google_gmail.get_email", "google_gmail.search_emails"].sort(),
    );
    expect(next).not.toContain("google_gmail.send_email");
    expect(next).not.toContain("google_docs.get_document");
  });
});

describe("connector master toggle", () => {
  const githubConnected = applyConnectorConnectionState(buildConnectorProviders(connectorItems), [
    {
      provider: "github",
      name: "GitHub",
      connected: true,
      configured: true,
      auth_mode: "oauth",
      category: "integration",
      credential_fields: [],
      scope_options: [],
      tools: [],
      auth_actions: [],
      actions: [],
    },
  ]);
  const github = githubConnected[0];
  const slack = githubConnected[1];

  it("off → enables all available+granted action ids only", () => {
    expect(connectorMasterState(github, [])).toBe("off");
    expect(toggleConnectorMaster(github, ["web_search"]).sort()).toEqual(
      ["github.create_issue", "github.list_issues", "web_search"].sort(),
    );
  });

  it("partial/on → clears the provider's actions, leaving other ids alone", () => {
    const ids = ["github.list_issues", "web_search"];
    expect(connectorMasterState(github, ids)).toBe("partial");
    expect(toggleConnectorMaster(github, ids)).toEqual(["web_search"]);
    const all = ["github.list_issues", "github.create_issue"];
    expect(connectorMasterState(github, all)).toBe("on");
    expect(toggleConnectorMaster(github, all)).toEqual([]);
  });

  it("a fully unavailable provider is always off and never enables anything", () => {
    expect(connectorMasterState(slack, [])).toBe("off");
    expect(toggleConnectorMaster(slack, [])).toEqual([]);
  });
});

describe("buildCatalogItems connector visibility", () => {
  function entry(overrides: Partial<ToolCatalogEntry>): ToolCatalogEntry {
    return {
      id: "x",
      name: "X",
      group: "built-in",
      description: "",
      requires_credentials: false,
      credential_fields: [],
      available: true,
      auth_kind: "none",
      connected: false,
      connection_provider: null,
      actions: [],
      ...overrides,
    };
  }

  it("keeps unavailable connector entries but still hides other unavailable groups", () => {
    const items = buildCatalogItems([
      entry({ id: "web_search", name: "Web Search" }),
      entry({ id: "mcp_github", name: "GitHub", group: "mcp-server", available: false }),
      entry({
        id: "slack.send_message",
        name: "Slack: send message",
        group: "connector",
        available: false,
      }),
    ]);
    expect(items.map((t) => t.id)).toEqual(["web_search", "slack.send_message"]);
    expect(items[1].available).toBe(false);
  });
});
