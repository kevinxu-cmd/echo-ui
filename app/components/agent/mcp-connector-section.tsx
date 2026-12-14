import { useState } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import { MasterSwitch } from "~/components/agent/mcp-provider-section";
import { ToolProviderIcon } from "~/components/agent/tool-provider-icons";
import {
  connectorMasterState,
  toggleConnectorMaster,
  type ConnectorAction,
  type ConnectorProvider,
  type McpEnabledState,
} from "./mcp-catalog";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/** Org-connection status for credential-backed connectors. Credential-less
 *  providers (http, hackernews) skip this — they have nothing to connect. */
function ConnectorStatusBadge({
  needsConnection,
  connected,
}: {
  needsConnection: boolean;
  connected: boolean;
}) {
  const { t } = useTranslation("common");
  if (!needsConnection) {
    return (
      <span
        className="inline-flex items-center gap-[6px] rounded-md shadow-elevation-0 border border-solid px-[8px] py-[4px] text-small font-semibold text-[var(--accent-green)]"
        style={{
          borderColor: "color-mix(in srgb, var(--accent-green) 30%, transparent)",
        }}
      >
        <span className="size-2 shrink-0 rounded-full bg-[var(--accent-green)]" aria-hidden />
        {t("agent.available", "Available")}
      </span>
    );
  }
  if (connected) {
    return (
      <span
        className="inline-flex items-center gap-[6px] rounded-md shadow-elevation-0 border border-solid px-[8px] py-[4px] text-small font-semibold text-[var(--accent-green)]"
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
    <Tooltip label={t("agent.connectFromConnectionsPage", "Connect this account from the Connections page.")}>
      <span
        className="inline-flex items-center gap-[6px] rounded-md shadow-elevation-0 border border-solid border-[var(--border-default)] px-[8px] py-[4px] text-small font-medium text-[var(--text-muted)]"
      >
        <span className="size-2 shrink-0 rounded-full bg-[var(--text-disabled)]" aria-hidden />
        {t("agent.notConnected", "Not connected")}
      </span>
    </Tooltip>
  );
}

/** One connector action row — same look as the integration ActionCheckbox. */
function ConnectorActionRow({
  action,
  checked,
  locked,
  lockedReason,
  presentational,
  onToggle,
}: {
  action: ConnectorAction;
  checked: boolean;
  locked: boolean;
  lockedReason?: string;
  presentational?: boolean;
  onToggle: () => void;
}) {
  // Display-only: same row, minus the checkbox control (published agent page).
  if (presentational) {
    return (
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
    );
  }
  return (
    <Tooltip label={locked && lockedReason ? lockedReason : action.description}>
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
            {locked && lockedReason ? (
              <Lucide.Lock className="size-3 shrink-0 text-[var(--text-disabled)]" strokeWidth={2} aria-hidden />
            ) : null}
          </span>
          <span className="mt-0.5 block text-caption leading-[1.35] text-[var(--text-muted)]">
            {locked && lockedReason ? lockedReason : action.description}
          </span>
        </span>
      </button>
    </Tooltip>
  );
}

function useActionLockReason() {
  const { t } = useTranslation("common");
  return (action: ConnectorAction, provider: ConnectorProvider): string | undefined => {
    if (!action.available) return t("agent.credentialsNotConfigured", "Credentials not configured on the server");
    if (provider.connectionProvider && !provider.connected) {
      return t("agent.notConnectedConnect", "Not connected - connect this account from the Connections page");
    }
    if (!action.granted) return t("agent.notGrantedByOrg", "Not granted by the org connection");
    return undefined;
  };
}

function ConnectorProviderCard({
  provider,
  enabledState,
  readOnly,
  presentational,
}: {
  provider: ConnectorProvider;
  enabledState: McpEnabledState;
  readOnly?: boolean;
  presentational?: boolean;
}) {
  const { t } = useTranslation("common");
  const actionLockReason = useActionLockReason();
  const [expanded, setExpanded] = useState(Boolean(presentational));
  const enabledIds = enabledState.enabledTools.map((e) => e.toolId);
  const master = connectorMasterState(provider, enabledIds);
  const grantableCount = provider.actions.filter((a) => a.available && a.granted).length;
  const enabledCount = provider.actions.filter((a) => enabledIds.includes(a.id)).length;
  // Denominator is the grantable set; if credentials vanished, fall back to the
  // stale enabled count so the fraction never reads as an impossible "1/0".
  const actionDenom = Math.max(grantableCount, enabledCount);
  const needsConnection = Boolean(provider.connectionProvider);
  // Turning off is always allowed (clear stale enables after disconnect);
  // turning on requires a live, granted connection.
  const canEnable =
    provider.available && (!needsConnection || provider.connected) && grantableCount > 0;
  const canMaster = !readOnly && (master !== "off" || canEnable);

  return (
    <article className="flex h-full flex-col rounded-[var(--radius-lg)] border border-solid border-border-subtle bg-[var(--bg-primary)] p-4 shadow-elevation-0">
      <div className="flex items-start gap-3">
        <span
          className="flex size-7 shrink-0 items-center justify-center rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]"
          aria-hidden
        >
          <ToolProviderIcon provider={provider.slug} size={16} className="text-[var(--text-secondary)]" />
        </span>
        <div className="min-w-0 flex-1">
          <p
            className="font-heading text-body font-semibold leading-[140%] tracking-heading text-[var(--text-primary)]"
          >
            {provider.name}
          </p>
          <div className="mt-2">
            <ConnectorStatusBadge needsConnection={needsConnection} connected={provider.connected} />
          </div>
        </div>
      </div>

      {!provider.available ? (
        <p className="mt-2 text-[11px] leading-[140%] text-[var(--text-secondary)]">
          {t("agent.askAdminConfigureConnector", "Ask an administrator to configure this connector's credentials on the server.")}
        </p>
      ) : null}
      {provider.available && needsConnection && !provider.connected ? (
        <p className="mt-2 text-[11px] leading-[140%] text-[var(--text-muted)]">
          {t("agent.notConnectedOrgAdmin", "Not connected - an org admin can connect this account from the Connections page.")}
        </p>
      ) : null}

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
              {provider.name} actions
            </span>
            <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
              {enabledCount}/{actionDenom}
            </span>
          </button>
          {presentational ? null : (
            <MasterSwitch
              state={master}
              canInteract={canMaster}
              label={t("agent.allProviderActions", "All {{name}} actions", { name: provider.name })}
              onClick={() => enabledState.setToolIds(toggleConnectorMaster(provider, enabledIds))}
            />
          )}
        </div>

        {expanded ? (
          <div className="flex flex-col gap-1 border-t border-solid border-[var(--border-subtle)] px-2.5 py-2">
            {provider.actions.map((action) => {
              const checked = enabledIds.includes(action.id);
              const lockedReason = actionLockReason(action, provider);
              // Already-enabled actions stay unlockable for uncheck even after
              // disconnect (same pattern as McpCard) so the owner can clear
              // stale enables.
              const locked = Boolean(readOnly) || (Boolean(lockedReason) && !checked);
              return (
                <ConnectorActionRow
                  key={action.id}
                  action={action}
                  checked={checked}
                  locked={locked}
                  lockedReason={locked && lockedReason ? lockedReason : undefined}
                  presentational={presentational}
                  onToggle={() => enabledState.toggle(action.id)}
                />
              );
            })}
          </div>
        ) : null}
      </div>
    </article>
  );
}

export interface McpConnectorSectionProps {
  providers: ConnectorProvider[];
  enabledState: McpEnabledState;
  readOnly?: boolean;
  /** Display-only: hide master switch + action checkboxes (published agent page). */
  presentational?: boolean;
}

/** Connector tools: one card per provider, whose actions switch on and off
 *  in the agent's `enabledTools` as tool ids, saved like every other tool. */
export function McpConnectorSection({
  providers,
  enabledState,
  readOnly,
  presentational,
}: McpConnectorSectionProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {providers.map((provider) => (
        <ConnectorProviderCard
          key={provider.slug}
          provider={provider}
          enabledState={enabledState}
          readOnly={readOnly}
          presentational={presentational}
        />
      ))}
    </div>
  );
}
