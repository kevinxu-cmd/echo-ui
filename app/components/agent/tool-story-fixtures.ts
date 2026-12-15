// An org's tool connections and an agent's tool catalog, shared by the agent tool and connection stories.
import type { ToolConnectionEntry, ToolCrudl } from "~/lib/agents.server";
import type { McpToolItem } from "./mcp-catalog";

function connection(over: Partial<ToolConnectionEntry> & Pick<ToolConnectionEntry, "provider" | "name">): ToolConnectionEntry {
  return {
    connected: false,
    configured: true,
    auth_mode: "oauth",
    category: "integration",
    credential_fields: [],
    scope_options: [],
    tools: [],
    auth_actions: [],
    actions: [],
    ...over,
  };
}

const action = (id: string, label: string, crudl: ToolCrudl, granted = true) => ({ id, label, description: "", crudl, granted });

const GMAIL_ACTIONS = [
  action("google_gmail.search_emails", "Search", "list"),
  action("google_gmail.read_email", "Read", "read"),
  action("google_gmail.send_email", "Send", "create"),
  action("google_gmail.delete_email", "Delete", "delete", false),
];

const DRIVE_ACTIONS = [
  action("google_drive.list_files", "List files", "list"),
  action("google_drive.read_file", "Read a file", "read"),
  action("google_drive.upload_file", "Upload", "create"),
];

export const STORY_CONNECTIONS: ToolConnectionEntry[] = [
  connection({ provider: "google_gmail", name: "Gmail", connected: true, actions: GMAIL_ACTIONS }),
  connection({ provider: "google_drive", name: "Google Drive", connected: true, actions: DRIVE_ACTIONS }),
  connection({ provider: "google_calendar", name: "Google Calendar" }),
  connection({
    provider: "jira",
    name: "Jira",
    auth_mode: "platform_key",
    credential_fields: [
      { key: "email", label: "email", secret: false },
      { key: "api_token", label: "api_token", secret: true },
    ],
  }),
  connection({ provider: "brave_search", name: "Brave Search", auth_mode: "platform_key", category: "built-in", configured: false }),
];

function integration(id: string, name: string, actions: McpToolItem["actions"]): McpToolItem {
  return {
    id,
    group: "integration",
    name,
    description: "",
    brandProvider: id,
    requiresConfig: true,
    available: true,
    authKind: "oauth",
    connected: true,
    connectionProvider: id,
    actions,
  };
}

function connector(id: string, name: string, connectionProvider: string | null): McpToolItem {
  return {
    id,
    group: "connector",
    name,
    description: "",
    requiresConfig: false,
    available: true,
    authKind: "none",
    connected: connectionProvider != null,
    connectionProvider,
    actions: [],
  };
}

export const STORY_TOOL_ITEMS: McpToolItem[] = [
  {
    id: "web_search",
    group: "built-in",
    name: "Web search",
    description: "Search the public web and cite the pages it read.",
    requiresConfig: false,
    available: true,
    authKind: "none",
    connected: false,
    connectionProvider: null,
    actions: [],
  },
  integration("google_gmail", "Gmail", GMAIL_ACTIONS),
  integration("google_drive", "Google Drive", DRIVE_ACTIONS),
  connector("github.list_issues", "GitHub: List issues", "github"),
  connector("github.create_issue", "GitHub: Create an issue", "github"),
  connector("hackernews.top_stories", "Hacker News: Top stories", null),
];

/** Tools the agent has on: web search, and Gmail search and send. */
export const STORY_ENABLED_TOOL_IDS = ["web_search", "google_gmail.search_emails", "google_gmail.send_email", "github.list_issues"];
