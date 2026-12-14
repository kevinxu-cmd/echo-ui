import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";

import { ConnectionsCatalog } from "~/components/agent/connections-catalog";
import { GoogleOAuthConnectDialog } from "~/components/agent/google-oauth-connect-dialog";
import { PlatformKeyConnectDialog } from "~/components/agent/platform-key-connect-dialog";
import { Callout } from "~/components/ui/molecules/callout";
import type { ToolConnectionEntry } from "~/lib/agents.server";
import {
  allProviderScopes,
  hasScopeChoices,
  isOAuthProvider,
  isPlatformKeyProvider,
  type ConnectionsActionData,
} from "~/lib/tool-connections";
import { cn } from "~/utils/cn";

export type ConnectionsPanelProps = {
  /** Server-sourced catalog; the panel mirrors it locally for optimistic flips. */
  connections: ToolConnectionEntry[];
  /** Org admin OR any team admin — non-managers see the catalog read-only. */
  canManage: boolean;
  /** Resource-route URL submits go to; defaults to the host route's own action. */
  submitAction?: string;
  /** Called after a successful connect/disconnect so the host can refresh its data. */
  onMutated?: () => void;
  /**
   * Wrap the catalog in a bordered card. The /connections page needs it (the
   * card frames the catalog's internal scroll in an h-screen layout); the
   * Settings modal renders bare inside its own flowing panel.
   */
  framed?: boolean;
  /** Forwarded to ConnectionsCatalog; false when the host header carries the title. */
  titleRow?: boolean;
  className?: string;
};

/**
 * Interactive org tool/MCP connections catalog for the /connections page. OAuth
 * connects navigate the browser to the provider and land back on /connections.
 */
export function ConnectionsPanel({
  connections: sourceConnections,
  canManage,
  submitAction,
  onMutated,
  framed = true,
  titleRow = true,
  className,
}: ConnectionsPanelProps) {
  const fetcher = useFetcher<ConnectionsActionData>();
  const [platformKeyTarget, setPlatformKeyTarget] = useState<ToolConnectionEntry | null>(null);
  const [oauthTarget, setOauthTarget] = useState<ToolConnectionEntry | null>(null);
  const [connections, setConnections] = useState(sourceConnections);
  const [pendingProvider, setPendingProvider] = useState<string | null>(null);
  const processedFetcherRef = useRef<unknown>(null);
  // A prior failed submit leaves its result in fetcher.data. Reopening a dialog
  // must not surface that stale error before the user acts — mark the result seen
  // at open time and suppress it until a fresh submit produces a new result.
  const dismissedErrorRef = useRef<unknown>(null);

  useEffect(() => {
    setConnections(sourceConnections);
  }, [sourceConnections]);

  const dialogSaving =
    (platformKeyTarget != null && pendingProvider === platformKeyTarget.provider) ||
    (oauthTarget != null && pendingProvider === oauthTarget.provider);
  const actionError =
    fetcher.state === "idle" &&
    fetcher.data &&
    !fetcher.data.ok &&
    fetcher.data !== dismissedErrorRef.current
      ? fetcher.data.error
      : null;
  // While the connect dialog is open it renders the error itself — keep the
  // panel banner for errors nothing else owns (e.g. disconnect failures).
  const bannerError = platformKeyTarget == null ? actionError : null;

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (processedFetcherRef.current === fetcher.data) return;
    processedFetcherRef.current = fetcher.data;
    const data = fetcher.data;

    if (data.ok && data.intent === "connect") {
      if (data.authorizeUrl) {
        window.location.href = data.authorizeUrl;
        return;
      }
      setConnections((prev) =>
        prev.map((entry) =>
          entry.provider === data.provider ? { ...entry, connected: true } : entry,
        ),
      );
      setPlatformKeyTarget(null);
      setOauthTarget(null);
      setPendingProvider(null);
      onMutated?.();
      return;
    }

    if (data.ok && data.intent === "disconnect") {
      setConnections((prev) =>
        prev.map((entry) =>
          entry.provider === data.provider ? { ...entry, connected: false } : entry,
        ),
      );
      setPendingProvider(null);
      onMutated?.();
      return;
    }

    setPendingProvider(null);
  }, [fetcher.data, fetcher.state, onMutated]);

  function submitOAuthConnect(provider: string, scopes: string[]) {
    setPendingProvider(provider);
    const fd = new FormData();
    fd.set("intent", "connect");
    fd.set("provider", provider);
    for (const scope of scopes) {
      fd.append("scopes", scope);
    }
    fetcher.submit(fd, { method: "post", action: submitAction });
  }

  function handleConnect(entry: ToolConnectionEntry) {
    // Opening a dialog: drop any stale error from a previous submit.
    dismissedErrorRef.current = fetcher.data;
    if (isPlatformKeyProvider(entry)) {
      setPlatformKeyTarget(entry);
      return;
    }
    if (isOAuthProvider(entry) && hasScopeChoices(entry)) {
      setOauthTarget(entry);
      return;
    }
    submitOAuthConnect(entry.provider, allProviderScopes(entry));
  }

  function handleOAuthConnect(scopes: string[]) {
    if (!oauthTarget) return;
    setOauthTarget(null);
    submitOAuthConnect(oauthTarget.provider, scopes);
  }

  function handlePlatformKeyConnect(values: Record<string, string>) {
    if (!platformKeyTarget) return;
    setPendingProvider(platformKeyTarget.provider);
    const fd = new FormData();
    fd.set("intent", "connect");
    fd.set("provider", platformKeyTarget.provider);
    fd.set("authMode", "platform_key");
    fd.set("credentials", JSON.stringify(values));
    fetcher.submit(fd, { method: "post", action: submitAction });
  }

  function handleDisconnect(provider: string) {
    setPendingProvider(provider);
    fetcher.submit({ intent: "disconnect", provider }, { method: "post", action: submitAction });
  }

  return (
    <div className={cn("flex min-h-0 flex-col gap-1", className)}>
      {bannerError ? (
        <Callout size="md" tone="danger">
          {bannerError}
        </Callout>
      ) : null}

      {framed ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-solid border-border-subtle bg-[var(--bg-primary)]">
          <ConnectionsCatalog
            connections={connections}
            isOrgAdmin={canManage}
            pendingProvider={pendingProvider}
            onConnect={handleConnect}
            onDisconnect={handleDisconnect}
            titleRow={titleRow}
          />
        </div>
      ) : (
        <ConnectionsCatalog
          connections={connections}
          isOrgAdmin={canManage}
          pendingProvider={pendingProvider}
          onConnect={handleConnect}
          onDisconnect={handleDisconnect}
          titleRow={titleRow}
        />
      )}

      <PlatformKeyConnectDialog
        open={platformKeyTarget != null}
        entry={platformKeyTarget}
        saving={dialogSaving}
        error={actionError}
        onConnect={handlePlatformKeyConnect}
        onCancel={() => {
          if (dialogSaving) return;
          setPlatformKeyTarget(null);
        }}
      />

      <GoogleOAuthConnectDialog
        open={oauthTarget != null}
        entry={oauthTarget}
        saving={dialogSaving}
        onConnect={handleOAuthConnect}
        onCancel={() => {
          if (dialogSaving) return;
          setOauthTarget(null);
        }}
      />
    </div>
  );
}
