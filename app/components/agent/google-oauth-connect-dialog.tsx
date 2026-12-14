import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ShieldCheck } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";
import type { ToolConnectionEntry } from "~/lib/agents.server";

export interface GoogleOAuthConnectDialogProps {
  /** Shows the dialog. It also needs an `entry` to show. */
  open: boolean;
  /** The Google connection to set up. Its permission options become the checkboxes. */
  entry: ToolConnectionEntry | null;
  /** True after Continue to Google: every control is disabled, and the button reads Redirecting. */
  saving: boolean;
  /** Called with the OAuth scopes behind the checked permissions when the reader clicks Continue to Google. */
  onConnect: (scopes: string[]) => void;
  /** Called when the reader clicks Cancel or the close button, clicks outside the dialog, or presses Escape. */
  onCancel: () => void;
}

/**
 * The dialog where an organization admin chooses what a Google connection can
 * do, such as reading or sending email, before continuing to Google's consent
 * screen. It opens from Connect on a Google product in Connections.
 *
 * Each permission is a checkbox that starts at its default, and Continue to
 * Google stays disabled until at least one is checked.
 */
export function GoogleOAuthConnectDialog({
  open,
  entry,
  saving,
  onConnect,
  onCancel,
}: GoogleOAuthConnectDialogProps) {
  const { t } = useTranslation("common");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  // The caller clears `entry` as it closes; keep the last one on screen for the exit.
  const [shown, setShown] = useState(entry);
  if (entry && entry !== shown) setShown(entry);

  useEffect(() => {
    if (!open || !entry) return;
    setSelected(
      Object.fromEntries(entry.scope_options.map((option) => [option.crudl, option.default])),
    );
  }, [open, entry]);

  if (!shown) return null;

  const selectedScopes = [
    ...new Set(
      shown.scope_options
        .filter((option) => selected[option.crudl])
        .flatMap((option) => option.scopes),
    ),
  ];
  const canSubmit = selectedScopes.length > 0;

  return (
    <Modal open={open && entry != null} onOpenChange={(next) => !next && onCancel()}>
      {/* 480 has no size preset. Default initial focus is the first scope checkbox. */}
      <ModalContent busy={saving} className="max-w-[480px]">
        <ModalHeader icon={ShieldCheck}>
          <ModalTitle>{t("agent.connectProvider", { name: shown.name, defaultValue: "Connect {{name}}" })}</ModalTitle>
          <ModalDescription>
            {t(
              "agent.googleOAuthHint",
              "Choose what this connection can do. Google's consent screen will reflect these permissions; you can change them anytime by reconnecting.",
            )}
          </ModalDescription>
        </ModalHeader>

        <ModalBody className="space-y-2">
          {shown.scope_options.map((option) => (
            <label
              key={option.crudl}
              className="flex cursor-pointer items-start gap-3 rounded-[10px] border border-solid border-[var(--border-default)] px-3 py-2.5 transition-colors duration-fast ease-standard hover:bg-[var(--bg-secondary)]"
            >
              <input
                type="checkbox"
                checked={selected[option.crudl] ?? false}
                onChange={(e) =>
                  setSelected((prev) => ({ ...prev, [option.crudl]: e.target.checked }))
                }
                disabled={saving}
                className="mt-0.5 size-4 shrink-0 accent-[var(--accent-blue)]"
              />
              <span className="min-w-0">
                <span className="block text-small font-medium text-[var(--text-primary)]">
                  {option.label}
                </span>
                <span className="mt-0.5 block text-small leading-[1.4] text-[var(--text-muted)]">
                  {option.description}
                </span>
              </span>
            </label>
          ))}
        </ModalBody>

        <ModalFooter>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            {t("agent.cancel", "Cancel")}
          </Button>
          <Button disabled={!canSubmit} isLoading={saving} onClick={() => onConnect(selectedScopes)}>
            {saving ? t("agent.redirecting", "Redirecting…") : t("agent.continueToGoogle", "Continue to Google")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
