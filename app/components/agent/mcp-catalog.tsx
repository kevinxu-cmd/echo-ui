import { Link } from "react-router";
import { useState, useMemo, useCallback, useId, useEffect } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import { McpConnectorSection } from "~/components/agent/mcp-connector-section";
import { McpOtherIntegrationsHint, McpProviderSection } from "~/components/agent/mcp-provider-section";
import { ProviderIcon } from "~/components/icons/provider-icon";
import { ScrollFade } from "~/components/scroll-fade";
import type { ToolActionEntry, ToolCatalogEntry, ToolConnectionEntry, ToolCrudl } from "~/lib/agents.server";
import { Field } from "~/components/ui/molecules/field";
import { SearchInput } from "~/components/ui/molecules/search-input";
import { Switch } from "~/components/ui/atoms/switch";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { PRIMARY_BUTTON_SURFACE } from "~/components/ui/atoms/button";

// ── Types ───────────────────────────────────────────────────────────────────────

export type McpGroup = "built-in" | "mcp-server" | "integration" | "connector";

export type McpActionItem = {
  id: string;
  label: string;
  description: string;
  crudl: ToolCrudl;
  granted: boolean;
};

export type McpToolItem = {
  id: string;
  group: McpGroup;
  name: string;
  description: string;
  /** Google service key for brand icon rendering, if applicable. */
  brandProvider?: string;
  /** If true, enabling opens the inline config/auth panel first. */
  requiresConfig: boolean;
  configFields?: { key: string; label: string; placeholder?: string; secret?: boolean }[];
  /** False for tools not yet shipped on the backend — rendered with a "Soon" badge. */
  available: boolean;
  /** How the tool authenticates: OAuth tools show a Connect button instead of a form. */
  authKind: "none" | "fields" | "oauth";
  /** For oauth tools: whether the org already has an active connection. */
  connected: boolean;
  /** Connections-page provider key this tool's credentials resolve under
   *  (outlook → microsoft). Null for credential-less tools. */
  connectionProvider: string | null;
  /** Per-action granularity (integration tools). Empty for built-ins / MCP. */
  actions: McpActionItem[];
};

/** CRUDL group order + labels for grouping an integration tool's actions. */
export const CRUDL_ORDER: ToolCrudl[] = ["create", "read", "update", "delete", "list"];
export const CRUDL_LABEL: Record<ToolCrudl, string> = {
  create: "connector.create",
  read: "connector.read",
  update: "connector.update",
  delete: "connector.delete",
  list: "connector.list",
};

// ── enabledTools ⇄ action-selection helpers ────────────────────────────────────

/** Whether an action reads as checked given the current enabled list. */
export function isActionChecked(_tool: McpToolItem, actionId: string, enabledIds: string[]): boolean {
  return enabledIds.includes(actionId);
}

function grantedActionIds(tool: McpToolItem): string[] {
  return tool.actions.filter((a) => a.granted).map((a) => a.id);
}

/** Toggle a single action. */
export function toggleActionInList(_tool: McpToolItem, actionId: string, enabledIds: string[]): string[] {
  return enabledIds.includes(actionId) ? enabledIds.filter((id) => id !== actionId) : [...enabledIds, actionId];
}

/** Count of this tool's actions currently enabled (granted actions only). */
export function enabledActionCount(tool: McpToolItem, enabledIds: string[]): number {
  return tool.actions.filter((a) => enabledIds.includes(a.id)).length;
}

export type MasterState = "off" | "partial" | "on";

export function masterState(tool: McpToolItem, enabledIds: string[]): MasterState {
  const grantedCount = grantedActionIds(tool).length;
  const enabled = enabledActionCount(tool, enabledIds);
  if (enabled === 0 || grantedCount === 0) return "off";
  return enabled >= grantedCount ? "on" : "partial";
}

/** Master toggle: enable all granted actions when off/partial, else clear all. */
export function toggleMasterInList(tool: McpToolItem, enabledIds: string[]): string[] {
  const actionIds = tool.actions.map((a) => a.id);
  const stripped = enabledIds.filter((id) => !actionIds.includes(id));
  return masterState(tool, enabledIds) === "off" ? [...stripped, ...grantedActionIds(tool)] : stripped;
}

/** Convert backend tool-catalog entries into renderable catalog items.
 *  Unshipped tools (`available: false`) are hidden until their backend lands.
 *  Connector actions are kept even when unavailable so an already-enabled
 *  action can still surface (and be turned off) after credentials disappear;
 *  the catalog view filters disconnected / unconfigured connectors separately. */
export function buildCatalogItems(entries: ToolCatalogEntry[]): McpToolItem[] {
  return entries.filter((entry) => entry.available || entry.group === "connector").map((entry) => ({
    id: entry.id,
    group: entry.group,
    name: entry.name,
    description: entry.description,
    requiresConfig: entry.requires_credentials,
    configFields: entry.credential_fields.map((f) => ({
      key: f.key,
      label: f.label,
      secret: f.secret,
    })),
    available: entry.available,
    authKind: entry.auth_kind,
    connected: entry.connected,
    connectionProvider: entry.connection_provider ?? null,
    actions: entry.actions.map((a: ToolActionEntry) => ({
      id: a.id,
      label: a.label,
      description: a.description,
      crudl: a.crudl,
      granted: a.granted,
    })),
  }));
}

/** Per-tool enabled state (stored in the shared hook). */
export type EnabledToolEntry = {
  toolId: string;
  /** Null until the config form is submitted (tools with `requiresConfig`). */
  configValues: Record<string, string> | null;
};

/** Shape returned by `useMcpEnabledTools`. Pass the whole tuple to both components. */
export type McpEnabledState = {
  enabledTools: EnabledToolEntry[];
  toggle: (toolId: string, configValues?: Record<string, string>) => void;
  disable: (toolId: string) => void;
  getEntry: (toolId: string) => EnabledToolEntry | undefined;
  /** Replace the whole enabled set WITHOUT firing onPersist — for hydrating
   *  from a loaded version or reverting to a saved baseline. */
  replaceAll: (toolIds: string[]) => void;
  /** Replace the whole enabled set AND fire onPersist — for action-level edits
   *  that rewrite the list (master/action toggles on integration cards). */
  setToolIds: (toolIds: string[]) => void;
};

export function useMcpEnabledTools(
  initialEnabledIds: string[] = [],
  onPersist?: (toolIds: string[]) => void,
): McpEnabledState {
  const [enabledTools, setEnabledTools] = useState<EnabledToolEntry[]>(() =>
    initialEnabledIds.map((toolId) => ({ toolId, configValues: null })),
  );

  const commit = useCallback(
    (next: EnabledToolEntry[]) => {
      setEnabledTools(next);
      onPersist?.(next.map((entry) => entry.toolId));
    },
    [onPersist],
  );

  const toggle = useCallback(
    (toolId: string, configValues?: Record<string, string>) => {
      const existing = enabledTools.find((e) => e.toolId === toolId);
      commit(
        existing
          ? enabledTools.filter((e) => e.toolId !== toolId)
          : [...enabledTools, { toolId, configValues: configValues ?? null }],
      );
    },
    [commit, enabledTools],
  );

  const disable = useCallback(
    (toolId: string) => {
      commit(enabledTools.filter((e) => e.toolId !== toolId));
    },
    [commit, enabledTools],
  );

  const getEntry = useCallback(
    (toolId: string) => enabledTools.find((e) => e.toolId === toolId),
    [enabledTools],
  );

  const replaceAll = useCallback((toolIds: string[]) => {
    setEnabledTools(toolIds.map((toolId) => ({ toolId, configValues: null })));
  }, []);

  const setToolIds = useCallback(
    (toolIds: string[]) => {
      const byId = new Map(enabledTools.map((e) => [e.toolId, e]));
      commit(toolIds.map((toolId) => byId.get(toolId) ?? { toolId, configValues: null }));
    },
    [commit, enabledTools],
  );

  return { enabledTools, toggle, disable, getEntry, replaceAll, setToolIds };
}

const GROUP_META: Record<McpGroup, { labelKey: string; label: string; icon: Lucide.LucideIcon }> = {
  "built-in": { labelKey: "agent.groupBuiltIn", label: "Built-in tools", icon: Lucide.Zap },
  "mcp-server": { labelKey: "connector.mcpServers", label: "MCP servers", icon: Lucide.Server },
  "integration": { labelKey: "agent.groupIntegrations", label: "Integrations", icon: Lucide.Plug },
  "connector": { labelKey: "agent.groupConnectors", label: "Connectors", icon: Lucide.Cable },
};

const ALL_GROUPS: McpGroup[] = ["built-in", "mcp-server", "integration", "connector"];

// ── Connector grouping (group "connector") ──────────────────────────────────────
// Connector catalog entries are flat per-action tools: id "{provider}.{action}"
// (e.g. "github.list_issues"), name "{Provider}: {action}" (e.g. "GitHub: list
// issues"). The tab presents them grouped by provider; enabling an action puts
// its flat tool id into `enabledTools` exactly like any other tool id.

export type ConnectorAction = {
  /** Flat catalog tool id ("github.list_issues") — what `enabledTools` stores. */
  id: string;
  label: string;
  description: string;
  available: boolean;
  /** True when the org connection authorizes this action (or no connection is required). */
  granted: boolean;
};

export type ConnectorProvider = {
  /** Tool-id prefix before the dot ("github"). */
  slug: string;
  /** Display name derived from the entry name's "Provider: " prefix ("GitHub"). */
  name: string;
  /** True when the server has this provider's credentials configured. */
  available: boolean;
  /** True when the org holds the connection these tools resolve credentials
   *  under. Only meaningful when {@link connectionProvider} is set. */
  connected: boolean;
  /** Connections-page provider key (outlook → microsoft); null when the
   *  provider needs no org connection (hackernews, http). */
  connectionProvider: string | null;
  actions: ConnectorAction[];
};

function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** Group connector catalog items by provider, sorted by display name. */
export function buildConnectorProviders(items: McpToolItem[]): ConnectorProvider[] {
  const bySlug = new Map<string, ConnectorProvider>();
  for (const item of items) {
    if (item.group !== "connector") continue;
    const dot = item.id.indexOf(".");
    const slug = dot > 0 ? item.id.slice(0, dot) : item.id;
    const colon = item.name.indexOf(": ");
    const providerName = colon > 0 ? item.name.slice(0, colon) : capitalize(slug);
    const bareLabel = (colon > 0 ? item.name.slice(colon + 2) : item.name).trim();
    const provider = bySlug.get(slug) ?? {
      slug,
      name: providerName,
      available: false,
      connected: false,
      connectionProvider: null,
      actions: [],
    };
    // Credential-less connectors are always "granted"; org-backed ones get
    // refined by {@link applyConnectorConnectionState} from /tools/connections.
    const needsConnection = Boolean(item.connectionProvider);
    provider.actions.push({
      id: item.id,
      label: bareLabel ? capitalize(bareLabel) : item.id,
      description: item.description,
      available: item.available,
      granted: !needsConnection,
    });
    if (item.available) provider.available = true;
    if (item.connected) provider.connected = true;
    if (item.connectionProvider) provider.connectionProvider = item.connectionProvider;
    bySlug.set(slug, provider);
  }
  return [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Overlay org connection + per-action grants onto connector provider cards.
 *  Catalog `connected` is per oauth_provider key already; this also applies
 *  `auth_actions` so enabling Gmail does not unlock Docs / Calendar / etc. */
export function applyConnectorConnectionState(
  providers: ConnectorProvider[],
  connections: ToolConnectionEntry[],
): ConnectorProvider[] {
  const byKey = new Map(connections.map((entry) => [entry.provider, entry]));
  return providers.map((provider) => {
    if (!provider.connectionProvider) {
      return {
        ...provider,
        actions: provider.actions.map((action) => ({ ...action, granted: true })),
      };
    }
    const entry = byKey.get(provider.connectionProvider);
    const connected = entry?.connected ?? provider.connected;
    const grantedById = new Map((entry?.actions ?? []).map((action) => [action.id, action.granted]));
    const authSet = new Set(entry?.auth_actions ?? []);
    return {
      ...provider,
      connected,
      actions: provider.actions.map((action) => {
        if (!connected) return { ...action, granted: false };
        if (grantedById.has(action.id)) {
          return { ...action, granted: Boolean(grantedById.get(action.id)) };
        }
        // Connected with empty auth_actions ⇒ all actions granted (Contacts).
        return { ...action, granted: authSet.size === 0 || authSet.has(action.id) };
      }),
    };
  });
}

/** Providers the MCP tab should render: credential-less when available, or
 *  org-connected; always keep a card if the agent already enabled an action. */
export function visibleConnectorProviders(
  providers: ConnectorProvider[],
  enabledIds: ReadonlySet<string>,
): ConnectorProvider[] {
  return providers.filter((provider) => {
    if (provider.actions.some((action) => enabledIds.has(action.id))) return true;
    if (!provider.available) return false;
    if (!provider.connectionProvider) return true;
    return provider.connected;
  });
}

function grantableConnectorActionIds(provider: ConnectorProvider): string[] {
  return provider.actions.filter((a) => a.available && a.granted).map((a) => a.id);
}

/** Master state over a connector provider's granted+available actions.
 *  Stale enabled ids (credentials revoked / scopes lost) still count as
 *  partial/on so the owner can clear them with the master switch. */
export function connectorMasterState(
  provider: ConnectorProvider,
  enabledIds: string[],
): MasterState {
  const grantableIds = grantableConnectorActionIds(provider);
  const enabledOnProvider = provider.actions.filter((a) => enabledIds.includes(a.id)).length;
  if (enabledOnProvider === 0) return "off";
  if (grantableIds.length === 0) return "partial";
  const enabledGrantable = grantableIds.filter((id) => enabledIds.includes(id)).length;
  return enabledGrantable >= grantableIds.length ? "on" : "partial";
}

/** Master toggle: enable all granted+available actions when off, else clear the provider's actions. */
export function toggleConnectorMaster(
  provider: ConnectorProvider,
  enabledIds: string[],
): string[] {
  const actionIds = new Set(provider.actions.map((a) => a.id));
  const stripped = enabledIds.filter((id) => !actionIds.has(id));
  if (connectorMasterState(provider, enabledIds) === "off") {
    return [...stripped, ...grantableConnectorActionIds(provider)];
  }
  return stripped;
}

// ── Inline config/auth panel ─────────────────────────────────────────────────────

function McpConfigPanel({
  tool,
  onConfirm,
  onCancel,
}: {
  tool: McpToolItem;
  onConfirm: (values: Record<string, string>) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("common");
  const [values, setValues] = useState<Record<string, string>>(
    () => Object.fromEntries((tool.configFields ?? []).map((f) => [f.key, ""])),
  );
  const formId = useId();

  const allFilled = (tool.configFields ?? []).every((f) => values[f.key]?.trim());

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!allFilled) return;
    onConfirm(values);
  }

  return (
    <div className="mt-2 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
      <div className="mb-2 flex items-center gap-1.5">
        <Lucide.KeyRound className="size-3.5 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
        <span className="text-small font-semibold text-[var(--text-secondary)]">{t("agent.configureTool", { name: tool.name, defaultValue: "Configure {{name}}" })}</span>
      </div>
      <form id={formId} onSubmit={handleSubmit} className="space-y-2">
        {(tool.configFields ?? []).map((field) => (
          <Field key={field.key} labelTone="muted" label={field.label} className="gap-0.5">
            <input
              type={field.secret ? "password" : "text"}
              value={values[field.key] ?? ""}
              onChange={(e) =>
                setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
              }
              placeholder={field.placeholder}
              autoComplete={field.secret ? "new-password" : "off"}
              className="w-full rounded-[6px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2 py-1.5 text-small leading-[1.5] text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] focus:border-[var(--border-default)] focus:outline-none"
            />
          </Field>
        ))}
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-[6px] px-2.5 py-1 text-small font-medium text-[var(--text-secondary)] transition-colors duration-fast ease-standard hover:text-[var(--text-primary)] focus:outline-none focus-visible:underline"
          >
            {t("agent.cancel", "Cancel")}
          </button>
          <button
            type="submit"
            form={formId}
            disabled={!allFilled}
            className={`${PRIMARY_BUTTON_SURFACE} rounded-[6px] px-2.5 py-1 text-small font-medium transition-[background-color,opacity,transform] duration-fast ease-standard active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-orange)]`}
          >
            {t("agent.connect", "Connect")}
          </button>
        </div>
      </form>
    </div>
  );
}

// ── Individual catalog card ──────────────────────────────────────────────────────

function McpCard({
  tool,
  enabledEntry,
  onToggle,
  readOnly,
  presentational,
}: {
  tool: McpToolItem;
  enabledEntry: EnabledToolEntry | undefined;
  onToggle: (toolId: string, configValues?: Record<string, string>) => void;
  readOnly?: boolean;
  presentational?: boolean;
}) {
  const { t } = useTranslation("common");
  const isEnabled = enabledEntry !== undefined;
  const isOauth = tool.authKind === "oauth";
  // OAuth tools unlock only after an org admin connects the provider
  // (Connections page in the sidebar). Locking gates ENABLING; an already
  // enabled tool can always be turned off outside read-only views.
  const isLocked =
    !tool.available || readOnly === true || (isOauth && !tool.connected);
  const canInteract = isEnabled ? !readOnly && tool.available : !isLocked;
  // configuring = enabled click on a requiresConfig tool, but not yet confirmed
  const [configuring, setConfiguring] = useState(false);

  // If the tool is disabled externally (e.g. removed via the connected panel while the
  // config panel is open), close the config panel so it doesn't linger in an orphaned state.
  useEffect(() => {
    if (!isEnabled) setConfiguring(false);
  }, [isEnabled]);

  function handleToggleClick() {
    if (!canInteract) return;
    if (isEnabled) {
      onToggle(tool.id); // disable — allowed even when the provider is disconnected
      setConfiguring(false);
      return;
    }
    if (isOauth) {
      // Connection already verified via isLocked — just enable.
      onToggle(tool.id);
      return;
    }
    if (tool.requiresConfig) {
      setConfiguring(true);
      return;
    }
    onToggle(tool.id);
  }

  function handleConfigConfirm(values: Record<string, string>) {
    setConfiguring(false);
    onToggle(tool.id, values);
  }

  function handleConfigCancel() {
    setConfiguring(false);
  }

  return (
    <div
      className={`rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-3 shadow-elevation-0 transition-[border-color,background-color] duration-fast ease-standard hover:border-[var(--border-default)] ${!tool.available ? "opacity-60" : ""}`}
    >
      <div className="flex items-start gap-3">
        {/* Icon */}
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]"
          aria-hidden
        >
          <ProviderIcon slug={tool.connectionProvider ?? tool.id} size={16} className="size-4" />
        </span>

        {/* Name + description */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p
              className="text-small font-medium leading-snug text-[var(--text-primary)]"
            >
              {tool.name}
            </p>
            {!tool.available ? (
              <span className="inline-flex items-center rounded-md shadow-elevation-0 border border-solid border-[var(--border-subtle)] px-[8px] py-[4px] text-caption font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                {t("agent.soon", "Soon")}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-[11px] leading-[1.45] text-[var(--text-secondary)]">
            {tool.description}
          </p>
          {(isOauth && tool.connected) || (isEnabled && enabledEntry?.configValues != null) ? (
            <span className="mt-1 inline-flex items-center gap-1 rounded-md shadow-elevation-0 bg-[var(--accent-green-tint)] px-[8px] py-[4px] text-caption font-medium text-[var(--accent-dark-green)]">
              <Lucide.Check className="size-2.5 shrink-0" strokeWidth={2.5} aria-hidden />
              {t("agent.connected", "Connected")}
            </span>
          ) : isOauth && tool.available ? (
            <Tooltip label={t("agent.orgAdminConnectHint", "An org admin can connect this provider from the Connections page.")}>
              <span
                className="mt-1 inline-flex items-center gap-1 rounded-md shadow-elevation-0 bg-[var(--bg-tertiary)] px-[8px] py-[4px] text-caption font-medium text-[var(--text-secondary)]"
              >
                <Lucide.KeyRound className="size-2.5 shrink-0" strokeWidth={2.5} aria-hidden />
                {t("agent.notConnectedAskAdmin", "Not connected; ask an org admin")}
              </span>
            </Tooltip>
          ) : null}
        </div>

        {/* Toggle */}
        {presentational ? null : (
        <div className="shrink-0">
          <Tooltip label={!tool.available ? t("agent.comingSoon", "Coming soon") : undefined}>
            <Switch
              size="sm"
              on={isEnabled}
              disabled={!canInteract}
              ariaLabel={tool.name}
              onChange={handleToggleClick}
            />
          </Tooltip>
        </div>
        )}
      </div>

      {/* Inline config panel (opens when requiresConfig + user clicked Enable) */}
      {configuring ? (
        <McpConfigPanel
          tool={tool}
          onConfirm={handleConfigConfirm}
          onCancel={handleConfigCancel}
        />
      ) : null}
    </div>
  );
}

// ── McpCatalog ───────────────────────────────────────────────────────────────────

export interface McpCatalogProps {
  items: McpToolItem[];
  toolConnections: ToolConnectionEntry[];
  isOrgAdmin: boolean;
  enabledState: McpEnabledState;
  readOnly?: boolean;
  /** Display-only (e.g. published agent page): hides the per-card toggle,
   *  provider master switch, and action checkbox — everything else unchanged. */
  presentational?: boolean;
}

export function McpCatalog({ items, toolConnections, isOrgAdmin, enabledState, readOnly, presentational }: McpCatalogProps) {
  const { t } = useTranslation("common");
  const { getEntry, toggle } = enabledState;

  const googleIntegrationTools = useMemo(
    () => items.filter((tool) => tool.group === "integration" && tool.brandProvider),
    [items],
  );
  const otherIntegrationTools = useMemo(
    () => items.filter((tool) => tool.group === "integration" && !tool.brandProvider),
    [items],
  );
  const nonIntegrationItems = useMemo(
    () => items.filter((tool) => tool.group !== "integration" && tool.group !== "connector"),
    [items],
  );
  const connectorProviders = useMemo(
    () =>
      applyConnectorConnectionState(
        buildConnectorProviders(items.filter((tool) => tool.group === "connector")),
        toolConnections,
      ),
    [items, toolConnections],
  );
  const connectorConnectionProviders = useMemo(
    () =>
      new Set(
        connectorProviders
          .map((provider) => provider.connectionProvider)
          .filter((provider): provider is string => Boolean(provider)),
      ),
    [connectorProviders],
  );

  const [search, setSearch] = useState("");
  const [filterGroup, setFilterGroup] = useState<McpGroup | "all">("all");

  const filteredNonIntegration = useMemo(() => {
    const q = search.trim().toLowerCase();
    return nonIntegrationItems.filter((tool) => {
      const matchesGroup = filterGroup === "all" || filterGroup === tool.group;
      const matchesSearch =
        !q ||
        tool.name.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q);
      return matchesGroup && matchesSearch;
    });
  }, [nonIntegrationItems, search, filterGroup]);

  const filteredOtherIntegrations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (filterGroup !== "all" && filterGroup !== "integration") return [];
    return otherIntegrationTools.filter((tool) => {
      const matchesSearch =
        !q ||
        tool.name.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q);
      return matchesSearch;
    });
  }, [otherIntegrationTools, search, filterGroup]);

  const enabledIds = useMemo(
    () => new Set(enabledState.enabledTools.map((entry) => entry.toolId)),
    [enabledState.enabledTools],
  );

  const integrationConnections = useMemo(
    () =>
      toolConnections.filter((entry) => {
        if (entry.category !== "integration") return false;
        if (connectorConnectionProviders.has(entry.provider)) return false;
        if (entry.connected) return true;
        // Not connected → the tools can't be enabled; hide the section unless
        // the agent already has something enabled on it (must stay visible so
        // the owner can turn it off).
        return items.some(
          (tool) =>
            tool.brandProvider === entry.provider &&
            (enabledIds.has(tool.id) || tool.actions.some((action) => enabledIds.has(action.id))),
        );
      }),
    [toolConnections, items, enabledIds, connectorConnectionProviders],
  );

  const filteredConnections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (filterGroup !== "all" && filterGroup !== "integration") return [];
    if (!q) return integrationConnections;
    return integrationConnections.filter(
      (entry) =>
        entry.name.toLowerCase().includes(q) ||
        entry.tools.some((name) => name.toLowerCase().includes(q)),
    );
  }, [integrationConnections, search, filterGroup]);

  const showIntegrations =
    filterGroup === "all" || filterGroup === "integration"
      ? filteredConnections.length > 0 || filteredOtherIntegrations.length > 0
      : false;

  const filteredConnectorProviders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const visible = visibleConnectorProviders(connectorProviders, enabledIds);
    if (filterGroup !== "all" && filterGroup !== "connector") return [];
    if (!q) return visible;
    return visible.filter(
      (provider) =>
        provider.name.toLowerCase().includes(q) ||
        provider.actions.some(
          (action) =>
            action.label.toLowerCase().includes(q) ||
            action.description.toLowerCase().includes(q),
        ),
    );
  }, [connectorProviders, search, filterGroup, enabledIds]);

  const builtInItems = useMemo(
    () => filteredNonIntegration.filter((tool) => tool.group === "built-in"),
    [filteredNonIntegration],
  );
  const mcpServerItems = useMemo(
    () => filteredNonIntegration.filter((tool) => tool.group === "mcp-server"),
    [filteredNonIntegration],
  );

  const hasVisibleContent =
    builtInItems.length > 0 ||
    mcpServerItems.length > 0 ||
    showIntegrations ||
    filteredConnectorProviders.length > 0;

  const enabledCount = enabledState.enabledTools.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* ── Header bar: title + search + filter ── */}
      <div className="shrink-0 border-b border-solid border-[var(--border-subtle)] px-4 pb-3 pt-3">
        <div className="mb-2.5 flex items-center gap-2">
          <Lucide.Plug className="size-4 shrink-0 text-[var(--text-primary)]" strokeWidth={2} aria-hidden />
          <span
            className="text-body font-medium leading-[1.4] text-[var(--text-primary)]"
          >
            {t("agent.toolsAndMcpServers", "Tools & MCP servers")}
          </span>
          {enabledCount > 0 ? (
            <span className="inline-flex items-center rounded-md shadow-elevation-0 bg-[var(--accent-orange-tint)] px-[8px] py-[4px] text-[11px] font-medium text-[var(--accent-orange)]">
              {t("agent.nEnabled", { count: enabledCount, defaultValue: "{{count}} enabled" })}
            </span>
          ) : null}
        </div>

        {/* Search */}
        <div className="mb-2">
          <SearchInput
            size="sm"
            // sm leaves focus to a surrounding popover; this is a page panel, so it draws the ring itself.
            className="focus-within:shadow-[var(--shadow-focus)]"
            value={search}
            onValueChange={setSearch}
            placeholder={t("agent.searchCatalog", "Search tools, servers, integrations…")}
            aria-label={t("agent.searchCatalogLabel", "Search catalog")}
          />
        </div>

        {/* Group filter pills */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("agent.filterByGroup", "Filter by group")}>
          {(["all", ...ALL_GROUPS] as const).map((g) => {
            const isActive = filterGroup === g;
            const meta = g !== "all" ? GROUP_META[g] : null;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setFilterGroup(g)}
                aria-pressed={isActive}
                className={[
                  "inline-flex items-center gap-1 rounded-md shadow-elevation-0 border border-solid px-[8px] py-[4px] text-small font-medium leading-none",
                  "transition-[background-color,border-color,color] duration-fast ease-standard",
                  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-orange)]",
                  isActive
                    ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverse)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]",
                ].join(" ")}
              >
                {meta ? <meta.icon className="size-3 shrink-0" strokeWidth={2} aria-hidden /> : null}
                {g === "all" ? t("agent.filterAll", "All") : meta ? t(meta.labelKey, meta.label) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Scrollable catalog ── */}
      <ScrollFade className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        {!hasVisibleContent ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
            <Lucide.SearchX className="size-8 text-[var(--text-disabled)]" strokeWidth={1.5} aria-hidden />
            <p className="text-small text-[var(--text-secondary)]">{t("agent.noToolsMatch", "No tools match your search.")}</p>
          </div>
        ) : (
          <>
            {(filterGroup === "all" || filterGroup === "built-in") && builtInItems.length > 0 ? (
              <section aria-labelledby="mcp-group-built-in">
                <div className="mb-2 flex items-center gap-1.5">
                  <Lucide.Zap
                    className="size-3.5 shrink-0 text-[var(--text-secondary)]"
                    strokeWidth={2}
                    aria-hidden
                  />
                  <h3
                    id="mcp-group-built-in"
                    className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
                  >
                    {t(GROUP_META["built-in"].labelKey, GROUP_META["built-in"].label)}
                  </h3>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {builtInItems.map((tool) => (
                    <McpCard
                      key={tool.id}
                      tool={tool}
                      enabledEntry={getEntry(tool.id)}
                      onToggle={toggle}
                      readOnly={readOnly}
                      presentational={presentational}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {(filterGroup === "all" || filterGroup === "mcp-server") && mcpServerItems.length > 0 ? (
              <section aria-labelledby="mcp-group-mcp-server">
                <div className="mb-2 flex items-center gap-1.5">
                  <Lucide.Server
                    className="size-3.5 shrink-0 text-[var(--text-secondary)]"
                    strokeWidth={2}
                    aria-hidden
                  />
                  <h3
                    id="mcp-group-mcp-server"
                    className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
                  >
                    {t(GROUP_META["mcp-server"].labelKey, GROUP_META["mcp-server"].label)}
                  </h3>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {mcpServerItems.map((tool) => (
                    <McpCard
                      key={tool.id}
                      tool={tool}
                      enabledEntry={getEntry(tool.id)}
                      onToggle={toggle}
                      readOnly={readOnly}
                      presentational={presentational}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {showIntegrations ? (
              <section aria-labelledby="mcp-group-integration">
                <div className="mb-2 flex items-center gap-1.5">
                  <Lucide.Plug
                    className="size-3.5 shrink-0 text-[var(--text-secondary)]"
                    strokeWidth={2}
                    aria-hidden
                  />
                  <h3
                    id="mcp-group-integration"
                    className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
                  >
                    {t(GROUP_META.integration.labelKey, GROUP_META.integration.label)}
                  </h3>
                  {isOrgAdmin ? (
                    <Link
                      to="/connections"
                      className="ml-auto text-[11px] font-medium text-[var(--text-secondary)] underline underline-offset-2 transition-colors duration-fast ease-standard hover:text-[var(--text-primary)]"
                    >
                      {t("agent.manageConnections", "Manage connections")}
                    </Link>
                  ) : null}
                </div>
                {filteredConnections.length > 0 ? (
                  <McpProviderSection
                    connections={filteredConnections}
                    integrationTools={googleIntegrationTools}
                    enabledState={enabledState}
                    readOnly={readOnly}
                    isOrgAdmin={isOrgAdmin}
                    presentational={presentational}
                  />
                ) : null}
                {filteredOtherIntegrations.length > 0 ? (
                  <div className={filteredConnections.length > 0 ? "mt-4" : ""}>
                    {filteredConnections.length > 0 ? <McpOtherIntegrationsHint /> : null}
                    <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                      {filteredOtherIntegrations.map((tool) => (
                        <McpCard
                          key={tool.id}
                          tool={tool}
                          enabledEntry={getEntry(tool.id)}
                          onToggle={toggle}
                          readOnly={readOnly}
                          presentational={presentational}
                        />
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}

            {filteredConnectorProviders.length > 0 ? (
              <section aria-labelledby="mcp-group-connector">
                <div className="mb-2 flex items-center gap-1.5">
                  <Lucide.Cable
                    className="size-3.5 shrink-0 text-[var(--text-secondary)]"
                    strokeWidth={2}
                    aria-hidden
                  />
                  <h3
                    id="mcp-group-connector"
                    className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
                  >
                    {t(GROUP_META.connector.labelKey, GROUP_META.connector.label)}
                  </h3>
                </div>
                <McpConnectorSection
                  providers={filteredConnectorProviders}
                  enabledState={enabledState}
                  readOnly={readOnly}
                  presentational={presentational}
                />
              </section>
            ) : null}
          </>
        )}
      </ScrollFade>
    </div>
  );
}
