import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyRound } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { Input } from "~/components/ui/atoms/input";
import { Callout } from "~/components/ui/molecules/callout";
import { Field } from "~/components/ui/molecules/field";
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
import { connectionFormFields } from "~/lib/connection-account";

export interface PlatformKeyConnectDialogProps {
  open: boolean;
  entry: ToolConnectionEntry | null;
  saving: boolean;
  /** Connect failure to surface in the dialog (e.g. a whoami credential rejection). */
  error?: string | null;
  onConnect: (values: Record<string, string>) => void;
  onCancel: () => void;
}

/** Collect the org's own credentials for platform-key tool connections:
 *  fields come from the provider's declared credential_fields (single api_key
 *  for Google Maps, email/token/site for Jira, refresh_token for Microsoft). */
export function PlatformKeyConnectDialog({
  open,
  entry,
  saving,
  error,
  onConnect,
  onCancel,
}: PlatformKeyConnectDialogProps) {
  const { t } = useTranslation("common");
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  // The caller clears `entry` as it closes; keep the last one on screen for the exit.
  const [shown, setShown] = useState(entry);
  if (entry && entry !== shown) setShown(entry);

  useEffect(() => {
    if (!open) setValues({});
  }, [open]);

  if (!shown) return null;

  const fields = connectionFormFields(shown.credential_fields);
  const canSubmit = fields.every((field) => !field.required || values[field.key]?.trim());

  return (
    <Modal open={open && entry != null} onOpenChange={(next) => !next && onCancel()}>
      <ModalContent size="sm" busy={saving} initialFocus={firstFieldRef}>
        <ModalHeader icon={KeyRound}>
          <ModalTitle>{t("agent.connectProvider", { name: shown.name, defaultValue: "Connect {{name}}" })}</ModalTitle>
          <ModalDescription>
            {t("agent.platformKeyHint", {
              name: shown.name,
              defaultValue:
                "Enter your organization's credentials. They are stored encrypted and used only when agents run {{name}} tools.",
            })}
          </ModalDescription>
        </ModalHeader>

        {/* A form so Enter in any field submits; `contents` keeps body and footer the panel's own flex children. */}
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit || saving) return;
            const payload: Record<string, string> = {};
            for (const field of fields) {
              payload[field.key] = values[field.key]?.trim() ?? "";
            }
            onConnect(payload);
          }}
        >
          <ModalBody className="space-y-3">
            {fields.map((field, index) => (
              <Field key={field.key} label={field.label}>
                <Input
                  ref={index === 0 ? firstFieldRef : undefined}
                  type={field.secret ? "password" : "text"}
                  value={values[field.key] ?? ""}
                  onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  autoComplete="off"
                  disabled={saving}
                  placeholder={
                    field.secret
                      ? t("connector.pasteYour", { label: field.label.toLowerCase(), defaultValue: "Paste your {{label}}" })
                      : ""
                  }
                />
              </Field>
            ))}
            {error ? (
              <Callout variant="inline" tone="danger">
                {error}
              </Callout>
            ) : null}
          </ModalBody>

          <ModalFooter>
            <Button variant="secondary" onClick={onCancel} disabled={saving}>
              {t("agent.cancel", "Cancel")}
            </Button>
            <Button type="submit" disabled={!canSubmit} isLoading={saving}>
              {saving ? t("agent.connecting", "Connecting…") : t("agent.connect", "Connect")}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
