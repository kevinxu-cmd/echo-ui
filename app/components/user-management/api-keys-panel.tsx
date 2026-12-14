import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";

import { useTimeZone } from "~/hooks/use-time-zone";
import { formatEditedDate } from "~/utils/format";
import { toast } from "~/components/ui/organisms/toaster";
import { Button } from "~/components/ui/atoms/button";
import { Input } from "~/components/ui/atoms/input";
import { Callout } from "~/components/ui/molecules/callout";
import { EmptyState } from "~/components/ui/molecules/empty-state";
import { ConfirmDialog } from "~/components/ui/organisms/confirm-dialog";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";
import { isImeComposing } from "~/lib/keyboard";

type ApiKey = {
  id: string;
  name: string;
  key_prefix: string;
  user_id: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

type CreatedKey = {
  id: string;
  name: string;
  key_prefix: string;
  raw_key: string;
  created_at: string;
};

export function ApiKeysPanel() {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [revealedKey, setRevealedKey] = useState<CreatedKey | null>(null);
  const [revealOpen, setRevealOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<ApiKey | null>(null);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const createButtonRef = useRef<HTMLButtonElement>(null);

  const loadKeys = useCallback(async () => {
    try {
      const res = await fetch("/api/api-keys", { credentials: "same-origin" });
      const body = await res.json();
      if (body?.ok && body.data?.items) setKeys(body.data.items);
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadKeys();
  }, [loadKeys]);

  const handleCreate = async (name: string) => {
    try {
      const res = await fetch("/api/api-keys", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const body = await res.json();
      if (body?.ok && body.data) {
        setRevealedKey(body.data as CreatedKey);
        setRevealOpen(true);
        await loadKeys();
        return null;
      }
      return body?.error ?? t("userManagement.failedToCreateApiKey", "Failed to create API key");
    } catch {
      return t("userManagement.failedToCreateApiKey", "Failed to create API key");
    }
  };

  const handleRevoke = async (keyId: string) => {
    try {
      const res = await fetch("/api/api-keys", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyId }),
      });
      const body = await res.json();
      if (body?.ok) {
        toast.success(t("userManagement.apiKeyRevoked", "API key revoked"));
        await loadKeys();
        return;
      }
      toast.error(body?.error ?? t("userManagement.failedToRevokeApiKey", "Failed to revoke API key"));
    } catch {
      toast.error(t("userManagement.failedToRevokeApiKey", "Failed to revoke API key"));
    }
    // Keeps the confirm open, with its own error line, for a retry.
    throw new Error("revoke failed");
  };

  const copyKey = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("userManagement.failedToCopy", "Failed to copy"));
    }
  };

  if (loading) {
    return (
      <div className="flex h-[200px] items-center justify-center">
        <p className="text-small text-[var(--text-muted)]">{t("userManagement.loadingApiKeys", "Loading API keys...")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[24px]">
      <div className="flex items-start justify-between gap-[16px]">
        <p className="min-w-0 max-w-[520px] text-small text-[var(--text-secondary)]">
          {t("userManagement.apiKeysDescription", "API keys allow programmatic access to Echo. Keys inherit your permissions and usage counts toward your inference credit.")}
        </p>
        <Button
          ref={createButtonRef}
          variant="primary"
          size="sm"
          leftIcon={<Lucide.Plus className="size-4" strokeWidth={2} aria-hidden />}
          onClick={() => setCreateOpen(true)}
        >
          {t("userManagement.createKey", "Create key")}
        </Button>
      </div>

      {keys.length === 0 ? (
        <EmptyState
          surface="card"
          icon={<Lucide.KeyRound />}
          title={t("userManagement.noApiKeysYet", "No API keys yet")}
          description={t("userManagement.createKeyHint", "Create a key to start using the Echo API programmatically.")}
        />
      ) : (
        <div className="overflow-hidden rounded-[12px] border border-solid border-border-subtle bg-[var(--bg-primary)] shadow-elevation-0">
          <div className="grid grid-cols-[1fr_120px_120px_40px] items-center gap-[8px] border-b border-solid border-border-subtle px-[16px] py-[10px]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t("userManagement.name", "Name")}</p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t("userManagement.key", "Key")}</p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t("userManagement.created", "Created")}</p>
            <div />
          </div>
          {keys.map((k) => (
            <div
              key={k.id}
              className="grid grid-cols-[1fr_120px_120px_40px] items-center gap-[8px] border-b border-solid border-border-subtle px-[16px] py-[12px] last:border-b-0"
            >
              <div className="flex min-w-0 flex-col">
                <p className="truncate text-small font-medium text-[var(--text-primary)]">
                  {k.name}
                </p>
                {k.last_used_at && (
                  <p className="text-[11px] leading-[14px] text-[var(--text-muted)]">
                    {t("userManagement.lastUsed", "Last used")} {formatRelative(k.last_used_at, timeZone, t)}
                  </p>
                )}
              </div>
              <p className="font-mono text-small leading-[16px] tracking-mono text-[var(--text-secondary)]">
                {k.key_prefix}{"..."}
              </p>
              <p className="text-small leading-[16px] text-[var(--text-muted)]">
                {formatRelative(k.created_at, timeZone, t)}
              </p>
              <button
                type="button"
                aria-label={t("userManagement.revokeKeyNamed", { name: k.name })}
                onClick={() => {
                  setRevokeTarget(k);
                  setRevokeOpen(true);
                }}
                className="flex size-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] transition-colors duration-base ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--accent-red)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              >
                <Lucide.Trash2 className="size-[14px]" strokeWidth={2} aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}

      <CreateApiKeyDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreate}
      />

      <Modal open={revealOpen} onOpenChange={setRevealOpen}>
        <ModalContent
          size="md"
          // The key is shown once: a stray click outside must not lose it.
          onInteractOutside={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => {
            // It opened from the create dialog, which is gone by now; hand focus
            // back to the button that started it, and drop the raw key.
            event.preventDefault();
            createButtonRef.current?.focus();
            setRevealedKey(null);
          }}
        >
          <ModalHeader icon={Lucide.KeyRound}>
            <ModalTitle>{t("userManagement.apiKeyCreated", "API key created")}</ModalTitle>
            <ModalDescription>{t("userManagement.copyKeyNow", "Copy your key now. You won't be able to see it again.")}</ModalDescription>
          </ModalHeader>
          {revealedKey && (
            <ModalBody className="flex flex-col gap-3">
              <p className="text-small font-medium text-[var(--text-primary)]">{revealedKey.name}</p>
              <div className="flex items-center gap-[8px] rounded-[10px] border border-solid border-border-subtle bg-[var(--bg-secondary)] p-[12px]">
                <code className="min-w-0 flex-1 break-all font-mono text-small tracking-mono text-[var(--text-primary)]">
                  {revealedKey.raw_key}
                </code>
                <button
                  type="button"
                  onClick={() => copyKey(revealedKey.raw_key)}
                  className="flex size-[32px] shrink-0 items-center justify-center rounded-[8px] text-[var(--text-muted)] transition-colors duration-base ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                  aria-label={t("userManagement.copyKey")}
                >
                  {copied
                    ? <Lucide.Check className="size-[16px] text-[var(--accent-green)]" strokeWidth={2} aria-hidden />
                    : <Lucide.Copy className="size-[16px]" strokeWidth={2} aria-hidden />}
                </button>
              </div>
              <Callout tone="warning" variant="inline" announce="off">
                {t("userManagement.keyShownOnce", "This key will only be shown once. Store it securely.")}
              </Callout>
            </ModalBody>
          )}
          <ModalFooter>
            <Button variant="primary" onClick={() => setRevealOpen(false)}>
              {t("userManagement.done", "Done")}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <ConfirmDialog
        open={revokeOpen}
        onOpenChange={setRevokeOpen}
        tone="destructive"
        icon={Lucide.KeyRound}
        size="sm"
        onConfirm={() => (revokeTarget ? handleRevoke(revokeTarget.id) : undefined)}
        title={t("userManagement.revokeApiKey", "Revoke API key")}
        description={t("userManagement.revokeApiKeyDesc", { name: revokeTarget?.name ?? "" })}
        confirmLabel={t("userManagement.revoke", "Revoke")}
      />
    </div>
  );
}

function CreateApiKeyDialog({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string) => Promise<string | null>;
}) {
  const { t } = useTranslation("common");
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClose = () => {
    setName("");
    onClose();
  };

  const handleSubmit = async () => {
    if (!name.trim()) return;
    setCreating(true);
    const err = await onCreate(name.trim());
    setCreating(false);
    if (err) {
      toast.error(err);
    } else {
      handleClose();
    }
  };

  return (
    <Modal open={open} onOpenChange={(next) => { if (!next) handleClose(); }}>
      <ModalContent size="sm" busy={creating} initialFocus={inputRef}>
        <ModalHeader icon={Lucide.Plus}>
          <ModalTitle>{t("userManagement.createApiKey", "Create API key")}</ModalTitle>
          <ModalDescription>
            {t("userManagement.createApiKeyDesc", "Give your key a name so you can identify it later.")}
          </ModalDescription>
        </ModalHeader>
        <ModalBody className="py-3">
          <Input
            ref={inputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("userManagement.keyNamePlaceholder")}
            aria-label={t("userManagement.keyName")}
            disabled={creating}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !isImeComposing(e) && name.trim() && !creating) void handleSubmit();
            }}
          />
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={handleClose} disabled={creating}>
            {t("common.cancel", "Cancel")}
          </Button>
          <Button variant="primary" disabled={!name.trim()} isLoading={creating} onClick={() => void handleSubmit()}>
            {t("userManagement.createKey", "Create key")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function formatRelative(iso: string, timeZone: string, t: (key: string, options?: Record<string, unknown>) => string): string {
  const date = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return t("chatSearch.justNow");
  if (diffMins < 60) return t("chatSearch.minutesAgo", { count: diffMins });
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return t("chatSearch.hoursAgo", { count: diffHours });
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return t("chatSearch.daysAgo", { count: diffDays });
  return formatEditedDate(date.getTime(), timeZone);
}
