// Type-only stand-in for the Echo app's server module of the same name;
// components import only these types from it.

/** The tiers a person can choose when publishing. */
export type SettableAgentVisibility = "personal" | "team_level" | "org_level";

/**
 * What an agent can BE, which is one more than what anyone can pick: `community` is
 * reached by listing a published agent, never by choosing it in a scope picker.
 */
export type AgentVisibility = SettableAgentVisibility | "community";

export type TeamOption = {
  teamId: string;
  name: string;
  /** Caller administers this team (affects which scopes they may create at). */
  isTeamAdmin?: boolean;
};

export type PublishedAgentDetail = {
  id: string;
  name: string;
  systemPrompt: string;
  description: string;
  model: string;
  tags: string[];
  keywords: string[];
  visibility: AgentVisibility;
  teamIds: string[];
  iconName?: string;
  color?: string;
  createdById: string;
  createdByName: string | null;
  sourceDraftId: string | null;
  updatedAt: number;
  enabledTools: string[];
};

export type LiteLLMModelOption = {
  id: string;
  label: string;
  provider: string;
};

export type ToolCatalogCredentialField = {
  key: string;
  label: string;
  secret: boolean;
};

export type ToolCrudl = "create" | "read" | "update" | "delete" | "list";

export type ToolActionEntry = {
  id: string;
  label: string;
  description: string;
  crudl: ToolCrudl;
  /** Whether the org connection authorizes this action (catalog entries). */
  granted: boolean;
};

export type ToolCatalogEntry = {
  id: string;
  name: string;
  group: "built-in" | "mcp-server" | "integration" | "connector";
  description: string;
  requires_credentials: boolean;
  credential_fields: ToolCatalogCredentialField[];
  available: boolean;
  auth_kind: "none" | "fields" | "oauth";
  connected: boolean;
  /** Connections-page provider key this tool's credentials resolve under
   *  (delegating providers report their shared sibling, e.g. outlook →
   *  microsoft). Null for credential-less tools. */
  connection_provider: string | null;
  actions: ToolActionEntry[];
};

export type ToolCredentialField = {
  key: string;
  label: string;
  secret: boolean;
};

export type ToolScopeOption = {
  /** CRUDL verb this consent option represents (unique per provider). */
  crudl: ToolCrudl;
  label: string;
  description: string;
  /** OAuth scopes this capability needs (union of checked options is requested). */
  scopes: string[];
  default: boolean;
};

export type ToolConnectionEntry = {
  provider: string;
  name: string;
  connected: boolean;
  configured: boolean;
  auth_mode: "oauth" | "platform_key" | "none";
  category: "built-in" | "mcp-server" | "integration";
  credential_fields: ToolCredentialField[];
  scope_options: ToolScopeOption[];
  tools: string[];
  auth_actions: string[];
  /** Implemented actions this connection grants (CRUDL + labels), when connected. */
  actions: ToolActionEntry[];
};
