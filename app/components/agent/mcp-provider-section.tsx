import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import * as Lucide from "lucide-react";
import { ProviderIcon } from "~/components/icons/provider-icon";
import type { ToolConnectionEntry } from "~/lib/agents.server";
import {
  CRUDL_LABEL,
  CRUDL_ORDER,
  enabledActionCount,
  isActionChecked,
  masterState,
  toggleActionInList,
  toggleMasterInList,
  type McpActionItem,
  type McpEnabledState,
  type McpToolItem,
} from "./mcp-catalog";
import { Switch } from "~/components/ui/atoms/switch";
import { Tooltip } from "~/components/ui/molecules/tooltip";

function StatusBadge({ connected }: { connected: boolean }) {
  const { t } = useTranslation("common");
  if (connected) {
    return (
      <span
        className="inline-flex items-center gap-[6px] rounded-md shadow-elevation-0 border border-solid px-[8px] py-[4px] text-small font-semibold leading-[140%] text-[var(--accent-green)]"
        style={{
          borderColor: "color-mix(in srgb, var(--accent-green) 30%, transparent)",
        }}
      >
        <span className="size-2 shrink-0 rounded-full bg-[var(--accent-green)]" aria-hidden />
        {t("agent.connected", "Connected")}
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

/** A provider's master switch: on when any of its granted actions is enabled,
 *  off otherwise. The connector section uses it too. */
export function MasterSwitch({
  state,
  canInteract,
  label,
  onClick,
}: {
  state: "off" | "partial" | "on";
  canInteract: boolean;
  label: string;
  onClick: () => void;
}) {
  // Partial (some but not all enabled) reads as on — clicking it clears all,
  // matching toggleMasterInList.
  return <Switch size="sm" on={state !== "off"} disabled={!canInteract} ariaLabel={label} onChange={onClick} />;
}

function ActionCheckbox({
  action,
  checked,
  locked,
  presentational,
  onToggle,
}: {
  action: McpActionItem;
  checked: boolean;
  locked: boolean;
  presentational?: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation("common");
  const lockedUngranted = locked && !action.granted;
  if (presentational) {
    return (
      <Tooltip label={action.description}>
        <div
          className="flex w-full items-start gap-2 rounded-[7px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2 py-1.5 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="text-small font-medium leading-[1.3] text-[var(--text-primary)]">
              {action.label}
            </span>
            <span className="mt-0.5 block text-caption leading-[1.35] text-[var(--text-muted)]">
              {action.description}
            </span>
          </span>
        </div>
      </Tooltip>
    );
  }
  return (
    <Tooltip label={lockedUngranted ? t("agent.notGrantedByOrg", "Not granted by the org connection") : action.description}>
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-disabled={locked}
        disabled={locked}
        onClick={() => {
          if (!locked) onToggle();
        }}
        className={[
          "flex w-full items-start gap-2 rounded-[7px] border border-solid px-2 py-1.5 text-left",
          "transition-[background-color,border-color] duration-fast ease-standard",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-orange)]",
          checked
            ? "border-[var(--accent-orange)]/40 bg-[var(--accent-orange-tint)]"
            : "border-[var(--border-subtle)] bg-[var(--bg-primary)]",
          locked ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-[var(--border-default)]",
        ].join(" ")}
      >
        <span
          className={[
            "mt-[1px] flex size-3.5 shrink-0 items-center justify-center rounded-[4px] border border-solid",
            checked
              ? "border-[var(--accent-orange)] bg-[var(--accent-orange)] text-[var(--text-inverse)]"
              : "border-[var(--border-default)] bg-[var(--bg-primary)]",
          ].join(" ")}
          aria-hidden
        >
          {checked ? <Lucide.Check className="size-2.5" strokeWidth={3} /> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="text-small font-medium leading-[1.3] text-[var(--text-primary)]">
              {action.label}
            </span>
            {lockedUngranted ? (
              <Lucide.Lock className="size-3 shrink-0 text-[var(--text-disabled)]" strokeWidth={2} aria-hidden />
            ) : null}
          </span>
          <span className="mt-0.5 block text-caption leading-[1.35] text-[var(--text-muted)]">
            {lockedUngranted ? t("agent.notGrantedByOrg", "Not granted by the org connection") : action.description}
          </span>
        </span>
      </button>
    </Tooltip>
  );
}

function ToolActionsBlock({
  tool,
  enabledIds,
  providerConnected,
  readOnly,
  presentational,
  onSetToolIds,
}: {
  tool: McpToolItem;
  enabledIds: string[];
  providerConnected: boolean;
  readOnly?: boolean;
  presentational?: boolean;
  onSetToolIds: (toolIds: string[]) => void;
}) {
  const { t } = useTranslation("common");
  const [expanded, setExpanded] = useState(Boolean(presentational));
  const master = masterState(tool, enabledIds);
  const enabledCount = enabledActionCount(tool, enabledIds);
  const grantedCount = tool.actions.filter((a) => a.granted).length;
  // Master enables the granted set; interactable when connected + not read-only.
  const canMaster = !readOnly && tool.available && providerConnected && grantedCount > 0;

  const groups = useMemo(
    () =>
      CRUDL_ORDER.map((crudl) => ({
        crudl,
        actions: tool.actions.filter((a) => a.crudl === crudl),
      })).filter((g) => g.actions.length > 0),
    [tool.actions],
  );

  if (tool.actions.length === 0) {
    return (
      <p className="mt-3 text-[11px] italic text-[var(--text-muted)]">
        {t("agent.noActionsYet", "No agent actions available yet.")}
      </p>
    );
  }

  return (
    <div className="mt-3 rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      <div className="flex items-center gap-2 px-2.5 py-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left focus:outline-none focus-visible:underline"
        >
          <Lucide.ChevronRight
            className={`size-3.5 shrink-0 text-[var(--text-secondary)] transition-transform duration-fast ${expanded ? "rotate-90" : ""}`}
            strokeWidth={2}
            aria-hidden
          />
          <span className="min-w-0 flex-1 truncate text-small font-medium text-[var(--text-primary)]">
            {tool.name} actions
          </span>
          <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
            {enabledCount}/{grantedCount}
          </span>
        </button>
        {presentational ? null : (
          <MasterSwitch
            state={master}
            canInteract={canMaster}
            label={t("agent.allProviderActions", "All {{name}} actions", { name: tool.name })}
            onClick={() => onSetToolIds(toggleMasterInList(tool, enabledIds))}
          />
        )}
      </div>

      {expanded ? (
        <div className="flex flex-col gap-2 border-t border-solid border-[var(--border-subtle)] px-2.5 py-2">
          {groups.map((group) => (
            <div key={group.crudl}>
              <p className="mb-1 text-caption font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                {t(CRUDL_LABEL[group.crudl])}
              </p>
              <div className="flex flex-col gap-1">
                {group.actions.map((action) => {
                  const checked = isActionChecked(tool, action.id, enabledIds);
                  const locked = Boolean(readOnly) || !tool.available || !providerConnected || !action.granted;
                  return (
                    <ActionCheckbox
                      key={action.id}
                      action={action}
                      checked={checked}
                      locked={locked}
                      presentational={presentational}
                      onToggle={() => onSetToolIds(toggleActionInList(tool, action.id, enabledIds))}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ProviderCard({
  entry,
  tools,
  enabledState,
  readOnly,
  isOrgAdmin,
  presentational,
}: {
  entry: ToolConnectionEntry;
  tools: McpToolItem[];
  enabledState: McpEnabledState;
  readOnly?: boolean;
  isOrgAdmin: boolean;
  presentational?: boolean;
}) {
  const { t } = useTranslation("common");
  const platformKey = entry.auth_mode === "platform_key";
  const enabledIds = useMemo(
    () => enabledState.enabledTools.map((e) => e.toolId),
    [enabledState.enabledTools],
  );

  return (
    <article className="flex h-full flex-col rounded-[var(--radius-lg)] border border-solid border-border-subtle bg-[var(--bg-primary)] p-4 shadow-elevation-0">
      <div className="flex items-start gap-3">
        <ProviderIcon slug={entry.provider} size={28} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p
            className="font-heading text-body font-semibold leading-[140%] tracking-heading text-[var(--text-primary)]"
          >
            {entry.name}
          </p>
          <div className="mt-2">
            <StatusBadge connected={entry.connected} />
          </div>
        </div>
      </div>

      <p
        className="mt-3 text-small leading-[140%] text-[var(--text-muted)]"
      >
        {platformKey
          ? t("agent.provideApiKeyHint", "Provide your organization's Google Maps API key in Connections.")
          : t("agent.connectOnceHint", "Connect once per org, then pick the actions this agent may perform.")}
      </p>

      {!entry.connected ? (
        <p className="mt-2 text-[11px] leading-[140%] text-[var(--text-secondary)]">
          {isOrgAdmin ? (
            <Link
              to="/connections"
              className="font-medium text-[var(--text-primary)] underline underline-offset-2 hover:text-[var(--accent-orange)]"
            >
              {t("agent.connectInConnections", "Connect in Connections")}
            </Link>
          ) : (
            t("agent.askAdminConnect", "Ask an org admin to connect this service in Connections.")
          )}
        </p>
      ) : null}

      {tools.length > 0 ? (
        tools.map((tool) => (
          <ToolActionsBlock
            key={tool.id}
            tool={tool}
            enabledIds={enabledIds}
            providerConnected={entry.connected}
            readOnly={readOnly}
            presentational={presentational}
            onSetToolIds={enabledState.setToolIds}
          />
        ))
      ) : (
        <p className="mt-3 text-[11px] italic text-[var(--text-muted)]">{t("agent.noToolsYet", "No agent tools available yet.")}</p>
      )}
    </article>
  );
}

export interface McpProviderSectionProps {
  connections: ToolConnectionEntry[];
  integrationTools: McpToolItem[];
  enabledState: McpEnabledState;
  readOnly?: boolean;
  isOrgAdmin: boolean;
  /** Display-only: hide master switch + action checkboxes (published agent page). */
  presentational?: boolean;
}

/** The Google integrations an agent can use: the same providers as the Connections page, with a toggle for each action. */
export function McpProviderSection({
  connections,
  integrationTools,
  enabledState,
  readOnly,
  isOrgAdmin,
  presentational,
}: McpProviderSectionProps) {
  const toolsByProvider = new Map<string, McpToolItem[]>();
  for (const tool of integrationTools) {
    if (!tool.brandProvider) continue;
    const list = toolsByProvider.get(tool.brandProvider) ?? [];
    list.push(tool);
    toolsByProvider.set(tool.brandProvider, list);
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {connections.map((entry) => (
        <ProviderCard
          key={entry.provider}
          entry={entry}
          tools={toolsByProvider.get(entry.provider) ?? []}
          enabledState={enabledState}
          readOnly={readOnly}
          isOrgAdmin={isOrgAdmin}
          presentational={presentational}
        />
      ))}
    </div>
  );
}

/** A note about integrations other than Google's, such as Notion and Jira, which the Connections page does not offer yet. */
export function McpOtherIntegrationsHint() {
  const { t } = useTranslation("common");
  return (
    <p className="text-[11px] leading-[140%] text-[var(--text-muted)]">
      {t("agent.otherIntegrationsHint", "Other third-party integrations below connect per agent when enabled.")}
    </p>
  );
}
