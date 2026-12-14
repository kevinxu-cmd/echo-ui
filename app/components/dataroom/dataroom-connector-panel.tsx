/**
 * Connectors panel: right-side push-in panel (same pattern as Quick View).
 * Lists connected sources, OAuth catalog entries, and the S3 credential form.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, HardDrive, Loader2, Plug, Plus, Unplug, X } from "lucide-react";
import { useTimeZone } from "~/hooks/use-time-zone";
import { Button } from "~/components/ui/atoms/button";
import { Input } from "~/components/ui/atoms/input";
import { Field } from "~/components/ui/molecules/field";
import { CONNECTOR_PROVIDER_ICON } from "~/components/dataroom/dataroom-cards";
import {
  CONNECTOR_CATALOG,
  HIDDEN_CONNECTOR_PROVIDERS,
  formatDataroomDate,
  type ConnectorProviderId,
  type DataroomConnector,
} from "~/components/dataroom/dataroom-data";
import { useScrollFade } from "~/lib/use-scroll-fade";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { isImeComposing } from "~/lib/keyboard";

const PANEL_WIDTH = 360;
/** Gutter between the grid and the panel, folded into the animated width. */
const PANEL_GAP = 4;

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-2 text-small font-semibold uppercase leading-4 text-[var(--text-muted)]">
      {children}
    </h3>
  );
}

function ConnectorRow({
  connector,
  onDisconnect,
}: {
  connector: DataroomConnector;
  onDisconnect: (id: string) => void;
}) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const Icon = CONNECTOR_PROVIDER_ICON[connector.provider];
  const needsAuth = connector.status === "needs-auth";
  const pending = connector.status === "pending";
  return (
    <li className="flex items-center gap-2.5 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-2">
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--bg-primary)] text-[var(--text-primary)]"
        aria-hidden
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin text-[var(--text-secondary)]" strokeWidth={2} />
        ) : (
          <Icon className="size-4" strokeWidth={2} />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p
          className="truncate text-small font-medium text-[var(--text-primary)]"
        >
          {connector.name}
        </p>
        <Tooltip label={connector.account}>
          <p className="truncate text-small leading-4 text-[var(--text-muted)]">
            {needsAuth
              ? t("dataroom.accessExpired", "Access expired")
              : pending
                ? t("dataroom.finishingSync", "Finishing initial sync…")
                : `${connector.account} · ${t("dataroom.synced", "synced")} ${formatDataroomDate(connector.lastSyncedAt, timeZone)}`}
          </p>
        </Tooltip>
      </div>
      <Tooltip label={connector.permissions.canDelete ? undefined : t("dataroom.onlyAdminsDisconnect", "Only org admins can disconnect sources")}>
        <Button
          size="icon-sm"
          variant="secondary"
          aria-label={t("dataroom.disconnectName", "Disconnect {{name}}", { name: connector.name })}
          disabled={!connector.permissions.canDelete}
          onClick={() => onDisconnect(connector.id)}
        >
          <Unplug className="size-4" strokeWidth={2} aria-hidden />
        </Button>
      </Tooltip>
    </li>
  );
}

export type S3ConnectFields = {
  displayName: string;
  bucket: string;
  prefix: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpointUrl: string;
};

function S3ConnectForm({
  connecting,
  onSubmit,
}: {
  connecting: boolean;
  onSubmit: (fields: S3ConnectFields) => void;
}) {
  const { t } = useTranslation("common");
  const [expanded, setExpanded] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [bucket, setBucket] = useState("");
  const [prefix, setPrefix] = useState("");
  const [region, setRegion] = useState("us-east-1");
  const [accessKeyId, setAccessKeyId] = useState("");
  const [secretAccessKey, setSecretAccessKey] = useState("");
  const [endpointUrl, setEndpointUrl] = useState("");

  const canSubmit =
    bucket.trim() && accessKeyId.trim() && secretAccessKey.trim() && !connecting;

  const submit = () => {
    if (!canSubmit) return;
    onSubmit({
      displayName: displayName.trim(),
      bucket: bucket.trim(),
      prefix: prefix.trim(),
      region: region.trim() || "us-east-1",
      accessKeyId: accessKeyId.trim(),
      secretAccessKey: secretAccessKey.trim(),
      endpointUrl: endpointUrl.trim(),
    });
  };

  return (
    <div className="overflow-hidden rounded-[10px] border border-solid border-[var(--border-subtle)]">
      <div className="flex items-center gap-2.5 px-2.5 py-2">
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
          aria-hidden
        >
          <HardDrive className="size-4" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-small font-medium text-[var(--text-primary)]"
          >
            Amazon S3
          </p>
          <p className="truncate text-small leading-4 text-[var(--text-muted)]">
            {t("dataroom.s3Blurb", "Buckets via access key or S3-compatible endpoint.")}
          </p>
        </div>
        {expanded ? (
          <button
            type="button"
            aria-expanded
            aria-label={t("dataroom.collapseS3", "Collapse S3 setup")}
            onClick={() => setExpanded(false)}
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            <ChevronDown className="size-4 rotate-180" strokeWidth={2} aria-hidden />
          </button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
            onClick={() => setExpanded(true)}
          >
            {t("dataroom.connect", "Connect")}
          </Button>
        )}
      </div>
      {expanded ? (
        <div className="flex flex-col gap-2.5 border-t border-solid border-[var(--border-subtle)] p-3">
          <Field label={t("dataroom.displayName", "Display name")}>
            <Input
              value={displayName}
              placeholder={t("dataroom.s3DisplayNamePlaceholder", "Company documents")}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </Field>
          <Field label={t("dataroom.bucket", "Bucket")}>
            <Input value={bucket} placeholder="my-bucket" onChange={(e) => setBucket(e.target.value)} />
          </Field>
          <Field label={t("dataroom.prefixOptional", "Prefix (optional)")}>
            <Input value={prefix} placeholder="team/docs/" onChange={(e) => setPrefix(e.target.value)} />
          </Field>
          <Field label={t("dataroom.region", "Region")}>
            <Input value={region} placeholder="us-east-1" onChange={(e) => setRegion(e.target.value)} />
          </Field>
          <Field label={t("dataroom.accessKeyId", "Access key ID")}>
            <Input value={accessKeyId} autoComplete="off" onChange={(e) => setAccessKeyId(e.target.value)} />
          </Field>
          <Field label={t("dataroom.secretAccessKey", "Secret access key")}>
            <Input
              type="password"
              value={secretAccessKey}
              autoComplete="new-password"
              onChange={(e) => setSecretAccessKey(e.target.value)}
            />
          </Field>
          <Field label={t("dataroom.endpointOptional", "Endpoint URL (optional)")}>
            <Input
              value={endpointUrl}
              placeholder={t("dataroom.s3EndpointPlaceholder", "http://127.0.0.1:9000 for MinIO")}
              onChange={(e) => setEndpointUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !isImeComposing(e)) submit();
              }}
            />
          </Field>
          <Button
            variant="primary"
            size="sm"
            isLoading={connecting}
            leftIcon={<Plug className="size-4" strokeWidth={2} aria-hidden />}
            disabled={!canSubmit}
            onClick={submit}
            className="self-end"
          >
            {connecting ? t("dataroom.connecting", "Connecting…") : t("dataroom.connectS3", "Connect S3")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function DataroomConnectorPanel({
  open,
  onClose,
  connectors,
  onConnect,
  onConnectS3,
  s3Connecting = false,
  onDisconnect,
}: {
  open: boolean;
  onClose: () => void;
  connectors: DataroomConnector[];
  onConnect: (provider: ConnectorProviderId, name: string) => void;
  onConnectS3: (fields: S3ConnectFields) => void;
  s3Connecting?: boolean;
  onDisconnect: (id: string) => void;
}) {
  const { t } = useTranslation("common");
  const connected = connectors.filter((c) => c.status === "connected");
  const attention = connectors.filter((c) => c.status !== "connected");
  const connectedProviders = new Set(connectors.map((c) => c.provider));
  const availableOAuthCatalog = CONNECTOR_CATALOG.filter(
    (entry) =>
      !HIDDEN_CONNECTOR_PROVIDERS.has(entry.provider) &&
      !connectedProviders.has(entry.provider) &&
      entry.provider !== "s3",
  );
  const showS3Form = !connectedProviders.has("s3");
  const scrollFade = useScrollFade<HTMLDivElement>();

  return (
    <aside
      aria-label={t("dataroom.connectorsPanel", "Connectors panel")}
      aria-hidden={!open}
      className="h-full shrink-0 overflow-hidden transition-[width] duration-slow ease-standard"
      style={{ width: open ? PANEL_WIDTH + PANEL_GAP : 0 }}
    >
      <div
        className="flex h-full flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]"
        style={{ width: PANEL_WIDTH, marginLeft: PANEL_GAP }}
      >
        {/* Panel header - 48px, aligned with the search row */}
        <div className="box-border flex h-[48px] shrink-0 items-center justify-between gap-2 border-b border-solid border-[var(--border-subtle)] px-4">
          <p
            className="flex items-center gap-2 text-small font-medium text-[var(--text-primary)]"
          >
            <Plug className="size-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
            {t("dataroom.connectors", "Connectors")}
          </p>
          <button
            type="button"
            aria-label={t("dataroom.closeConnectorsPanel", "Close connectors panel")}
            onClick={onClose}
            className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] active:bg-[var(--bg-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            <X className="size-4" strokeWidth={2} aria-hidden />
          </button>
        </div>

        {/* Body */}
        <div
          ref={scrollFade.ref}
          style={scrollFade.style}
          className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4"
        >
          <p className="text-small leading-4 text-[var(--text-muted)]">
            {t("dataroom.connectorsPanelDesc", "Org-level sources everyone on the team shares. Each connected source opens as a browsable directory in the dataroom.")}
          </p>

          <section>
            <SectionHeading>{t("dataroom.connected", "Connected")}</SectionHeading>
            {connected.length === 0 ? (
              <p className="rounded-[10px] border border-dashed border-[var(--border-default)] px-3 py-3.5 text-center text-small text-[var(--text-muted)]">
                {t("dataroom.nothingConnected", "Nothing connected yet - pick a source below.")}
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {connected.map((connector) => (
                  <ConnectorRow
                    key={connector.id}
                    connector={connector}
                    onDisconnect={onDisconnect}
                  />
                ))}
              </ul>
            )}
          </section>

          {attention.length > 0 && (
            <section>
              <SectionHeading>{t("dataroom.needsAttention", "Needs attention")}</SectionHeading>
              <ul className="flex flex-col gap-1.5">
                {attention.map((connector) => (
                  <ConnectorRow
                    key={connector.id}
                    connector={connector}
                    onDisconnect={onDisconnect}
                  />
                ))}
              </ul>
            </section>
          )}

          <section>
            <SectionHeading>{t("dataroom.available", "Available")}</SectionHeading>
            <div className="flex flex-col gap-1.5">
              {availableOAuthCatalog.length === 0 && !showS3Form ? (
                <p className="rounded-[10px] border border-dashed border-[var(--border-default)] px-3 py-3.5 text-center text-small text-[var(--text-muted)]">
                  {t("dataroom.allSourcesConnected", "All supported sources are connected.")}
                </p>
              ) : (
                <>
                  {availableOAuthCatalog.map((entry) => {
                    const Icon = CONNECTOR_PROVIDER_ICON[entry.provider];
                    return (
                      <div
                        key={entry.provider}
                        className="flex items-center gap-2.5 rounded-[10px] border border-solid border-[var(--border-subtle)] px-2.5 py-2"
                      >
                        <span
                          className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
                          aria-hidden
                        >
                          <Icon className="size-4" strokeWidth={2} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className="truncate text-small font-medium text-[var(--text-primary)]"
                          >
                            {entry.name}
                          </p>
                          <p className="truncate text-small leading-4 text-[var(--text-muted)]">
                            {entry.blurb}
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
                          onClick={() => onConnect(entry.provider, entry.name)}
                        >
                          {t("dataroom.connect", "Connect")}
                        </Button>
                      </div>
                    );
                  })}
                  {showS3Form ? (
                    <S3ConnectForm connecting={s3Connecting} onSubmit={onConnectS3} />
                  ) : null}
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </aside>
  );
}
