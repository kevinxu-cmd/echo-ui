import { useMemo, useState } from "react";
import * as Lucide from "lucide-react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { ToolProviderIcon } from "~/components/agent/tool-provider-icons";
import { ScrollFade } from "~/components/scroll-fade";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { PRIMARY_BUTTON_SURFACE } from "~/components/ui/atoms/button";
import type { ToolConnectionEntry } from "~/lib/agents.server";

type ConnectionGroup = "built-in" | "mcp-server" | "integration";
type ConnectionTab = "all" | ConnectionGroup;

const GROUP_ORDER: ConnectionGroup[] = ["built-in", "mcp-server", "integration"];

const GROUP_META: Record<ConnectionGroup, { label: string; icon: Lucide.LucideIcon }> = {
  "built-in": { label: "connector.builtInTools", icon: Lucide.Zap },
  "mcp-server": { label: "MCP servers", icon: Lucide.Server },
  integration: { label: "connector.integrations", icon: Lucide.Plug },
};

const TAB_META: Record<ConnectionTab, { label: string; icon: Lucide.LucideIcon }> = {
  all: { label: "connector.all", icon: Lucide.LayoutGrid },
  ...GROUP_META,
};

const TAB_ORDER: ConnectionTab[] = ["all", ...GROUP_ORDER];

function ConnectionProviderIcon({ entry }: { entry: ToolConnectionEntry }) {
  return <ToolProviderIcon provider={entry.provider} size={28} className="shrink-0" />;
}

function platformKeyDescription(entry: ToolConnectionEntry, t: TFunction): string {
  if (entry.provider === "brave_search") {
    return t(
      "agent.platformKeyBraveDesc",
      "Brave Search API key used only when the agent's model has no native web search (e.g. OpenAI). Gemini, Claude, and Perplexity use provider-native search automatically.",
    );
  }
  if (entry.provider === "google_maps") {
    return t("agent.platformKeyGoogleMapsDesc", "Provide your organization's Google Maps API key - no OAuth consent required.");
  }
  return t("agent.platformKeyDesc", "Provide your organization's API key - no OAuth consent required.");
}

function StatusBadge({ connected, alwaysOn = false }: { connected: boolean; alwaysOn?: boolean }) {
  const { t } = useTranslation("common");
  if (connected) {
    return (
      <span className="inline-flex items-center gap-[6px] rounded-md shadow-elevation-0 border border-solid border-transparent bg-[var(--accent-green-tint)] px-[8px] py-[4px] text-small font-semibold leading-[140%] text-[var(--accent-dark-green)]">
        <span className="size-2 shrink-0 rounded-full bg-[var(--accent-dark-green)]" aria-hidden />
        {alwaysOn ? t("agent.alwaysOn", "Always on") : t("agent.connected", "Connected")}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-[6px] rounded-md shadow-elevation-0 border border-solid border-[var(--border-default)] px-[8px] py-[4px] text-small font-medium leading-[140%] text-[var(--text-muted)]"
    >
      <span className="size-2 shrink-0 rounded-full bg-[var(--text-disabled)]" aria-hidden />
      {t("agent.notConnected", "Not connected")}
    </span>
  );
}

function ConnectionCard({
  entry,
  isOrgAdmin,
  pendingProvider,
  onConnect,
  onDisconnect,
}: {
  entry: ToolConnectionEntry;
  isOrgAdmin: boolean;
  pendingProvider: string | null;
  onConnect: (entry: ToolConnectionEntry) => void;
  onDisconnect: (provider: string) => void;
}) {
  const { t } = useTranslation("common");
  const platformKey = entry.auth_mode === "platform_key";
  const alwaysOn = entry.auth_mode === "none";
  const canAct = isOrgAdmin && entry.configured;
  const isBusy = pendingProvider === entry.provider;

  return (
    <article className="flex h-full flex-col rounded-[var(--radius-lg)] border border-solid border-border-subtle bg-[var(--bg-primary)] p-4 shadow-elevation-0 transition-[border-color,box-shadow] duration-fast ease-standard hover:border-[var(--border-default)] hover:shadow-elevation-1">
      <div className="flex items-center gap-3">
        <ConnectionProviderIcon entry={entry} />
        <p
          className="min-w-0 flex-1 truncate text-body font-medium leading-[21px] text-[var(--text-primary)]"
        >
          {entry.name}
        </p>
        <StatusBadge connected={entry.connected} alwaysOn={alwaysOn} />
      </div>

      <p
        className="mt-3 flex-1 text-small leading-[140%] text-[var(--text-muted)]"
      >
        {alwaysOn
          ? t("agent.builtInAlwaysOn", "Built in and always available - no connection needed. Enable its tools in agent settings.")
          : platformKey
          ? platformKeyDescription(entry, t)
          : t("agent.connectOncePerOrg", "Connect once per org, then enable matching tools from the MCP tab in agent settings.")}
      </p>

      {!entry.configured ? (
        <p
          className="mt-2 text-caption leading-[140%] text-[var(--text-muted)]"
        >
          {t("agent.credentialsNotConfigured", "Platform credentials are not configured.")}
        </p>
      ) : null}
      {!isOrgAdmin && !alwaysOn ? (
        <p
          className="mt-1 text-caption leading-[140%] text-[var(--text-muted)]"
        >
          {t("agent.onlyAdminsManage", "Only org or team admins can manage this connection.")}
        </p>
      ) : null}

      <div className="mt-auto flex justify-end gap-2 pt-4">
        {alwaysOn ? null : entry.connected ? (
          <>
            <button
              type="button"
              disabled={!canAct || isBusy}
              onClick={() => onConnect(entry)}
              className="rounded-[var(--radius-md)] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-3 py-1.5 text-small font-medium leading-[140%] text-[var(--text-secondary)] transition-colors duration-fast ease-standard hover:bg-[var(--bg-secondary)] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-orange)]"
            >
              {t("agent.reconnect", "Reconnect")}
            </button>
            <button
              type="button"
              disabled={!canAct || isBusy}
              onClick={() => onDisconnect(entry.provider)}
              className="rounded-[var(--radius-md)] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-3 py-1.5 text-small font-medium leading-[140%] text-[var(--accent-red)] transition-colors duration-fast ease-standard hover:bg-[var(--bg-secondary)] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-orange)]"
            >
              {isBusy ? t("common.working", "Working…") : t("agent.disconnect", "Disconnect")}
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={!canAct || isBusy}
            onClick={() => onConnect(entry)}
            className={`${PRIMARY_BUTTON_SURFACE} rounded-[var(--radius-md)] px-3 py-1.5 text-small font-semibold leading-[140%] transition-[background-color,opacity] duration-fast ease-standard disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-orange)]`}
          >
            {isBusy ? t("common.working", "Working…") : t("agent.connect", "Connect")}
          </button>
        )}
      </div>
    </article>
  );
}

function ConnectionGrid({
  entries,
  isOrgAdmin,
  pendingProvider,
  onConnect,
  onDisconnect,
}: {
  entries: ToolConnectionEntry[];
  isOrgAdmin: boolean;
  pendingProvider: string | null;
  onConnect: (entry: ToolConnectionEntry) => void;
  onDisconnect: (provider: string) => void;
}) {
  // Container query, not viewport breakpoints: the catalog also renders inside
  // the Settings modal, where the panel is far narrower than the viewport.
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @4xl:grid-cols-3">
        {entries.map((entry) => (
          <ConnectionCard
            key={entry.provider}
            entry={entry}
            isOrgAdmin={isOrgAdmin}
            pendingProvider={pendingProvider}
            onConnect={onConnect}
            onDisconnect={onDisconnect}
          />
        ))}
      </div>
    </div>
  );
}

function ConnectionGroupSection({
  group,
  entries,
  isOrgAdmin,
  pendingProvider,
  onConnect,
  onDisconnect,
}: {
  group: ConnectionGroup;
  entries: ToolConnectionEntry[];
  isOrgAdmin: boolean;
  pendingProvider: string | null;
  onConnect: (entry: ToolConnectionEntry) => void;
  onDisconnect: (provider: string) => void;
}) {
  const { t } = useTranslation("common");
  if (entries.length === 0) return null;
  const meta = GROUP_META[group];
  const GroupIcon = meta.icon;
  return (
    <section aria-labelledby={`connections-group-${group}`}>
      <div className="mb-2 flex items-center gap-1.5">
        <GroupIcon
          className="size-3.5 shrink-0 text-[var(--text-secondary)]"
          strokeWidth={2}
          aria-hidden
        />
        <h2
          id={`connections-group-${group}`}
          className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
        >
          {t(meta.label)}
        </h2>
      </div>
      <ConnectionGrid
        entries={entries}
        isOrgAdmin={isOrgAdmin}
        pendingProvider={pendingProvider}
        onConnect={onConnect}
        onDisconnect={onDisconnect}
      />
    </section>
  );
}

/** Shared info-tooltip copy; the Settings modal header renders it too. */
export const TOOL_CONNECTIONS_TOOLTIP =
  "Connect credentials once at the org level, then apply tools in agents or workflows.";

export interface ConnectionsCatalogProps {
  connections: ToolConnectionEntry[];
  isOrgAdmin: boolean;
  pendingProvider: string | null;
  onConnect: (entry: ToolConnectionEntry) => void;
  onDisconnect: (provider: string) => void;
  /** Hide the "Tool connections" title row when the host's header already carries it (Settings modal). */
  titleRow?: boolean;
}

export function ConnectionsCatalog({
  connections,
  isOrgAdmin,
  pendingProvider,
  onConnect,
  onDisconnect,
  titleRow = true,
}: ConnectionsCatalogProps) {
  const { t } = useTranslation("common");
  const [activeTab, setActiveTab] = useState<ConnectionTab>("all");
  const connectedCount = connections.filter((entry) => entry.connected).length;

  const connectionsByGroup = useMemo(() => {
    const grouped: Record<ConnectionGroup, ToolConnectionEntry[]> = {
      "built-in": [],
      "mcp-server": [],
      integration: [],
    };
    for (const entry of connections) {
      if (entry.category in grouped) {
        grouped[entry.category as ConnectionGroup].push(entry);
      }
    }
    return grouped;
  }, [connections]);

  const filteredConnections =
    activeTab === "all" ? [] : connectionsByGroup[activeTab as ConnectionGroup];

  const hasVisibleContent =
    activeTab === "all"
      ? GROUP_ORDER.some((group) => connectionsByGroup[group].length > 0)
      : filteredConnections.length > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-visible">
      <div className="shrink-0 border-b border-solid border-[var(--border-subtle)] px-4 pb-3 pt-3">
        {titleRow ? (
          <div className="mb-2.5 flex items-center gap-2">
            <Lucide.Plug className="size-4 shrink-0 text-[var(--text-primary)]" strokeWidth={2} aria-hidden />
            <span
              className="text-body font-medium leading-[1.4] text-[var(--text-primary)]"
            >
              {t("connector.toolConnections")}
            </span>
            <Tooltip
              side="bottom"
              align="start"
              delayDuration={0}
              label={TOOL_CONNECTIONS_TOOLTIP}
              className="w-[min(18.5rem,calc(100vw-2rem))] p-2.5 font-normal leading-[1.45] text-[var(--text-secondary)]"
            >
              <button
                type="button"
                aria-label={t("connector.aboutToolConnections", "About tool connections")}
                className="flex size-4 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors duration-base ease-out hover:text-[var(--text-secondary)] focus:outline-none"
              >
                <Lucide.Info className="size-3" strokeWidth={2} aria-hidden />
              </button>
            </Tooltip>
            {connectedCount > 0 ? (
              <span className="inline-flex items-center rounded-md shadow-elevation-0 bg-[var(--accent-green-tint)] px-[8px] py-[4px] text-[11px] font-medium text-[var(--accent-dark-green)]">
                {t("agent.connectedCount", "{{count}} connected", { count: connectedCount })}
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter connections">
          {TAB_ORDER.map((tab) => {
            const meta = TAB_META[tab];
            const isActive = activeTab === tab;
            const TabIcon = meta.icon;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab)}
                className={[
                  "inline-flex items-center gap-1 rounded-md shadow-elevation-0 border border-solid px-[8px] py-[4px] text-small font-medium leading-none",
                  "transition-[background-color,border-color,color] duration-fast ease-standard",
                  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-orange)]",
                  isActive
                    ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverse)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]",
                ].join(" ")}
              >
                {tab !== "all" ? (
                  <TabIcon className="size-3 shrink-0" strokeWidth={2} aria-hidden />
                ) : null}
                {t(meta.label)}
              </button>
            );
          })}
        </div>
      </div>

      <ScrollFade className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {!hasVisibleContent ? (
          <p
            className="py-8 text-center text-small leading-[140%] text-[var(--text-muted)]"
          >
            {t("agent.noProviders", "No providers in this category.")}
          </p>
        ) : activeTab === "all" ? (
          GROUP_ORDER.map((group) => (
            <ConnectionGroupSection
              key={group}
              group={group}
              entries={connectionsByGroup[group]}
              isOrgAdmin={isOrgAdmin}
              pendingProvider={pendingProvider}
              onConnect={onConnect}
              onDisconnect={onDisconnect}
            />
          ))
        ) : (
          <ConnectionGroupSection
            group={activeTab}
            entries={filteredConnections}
            isOrgAdmin={isOrgAdmin}
            pendingProvider={pendingProvider}
            onConnect={onConnect}
            onDisconnect={onDisconnect}
          />
        )}
      </ScrollFade>
    </div>
  );
}
