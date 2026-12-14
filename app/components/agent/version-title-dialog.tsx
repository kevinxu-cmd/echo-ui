import { useId, useRef, useState } from "react";
import { Tag } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/atoms/button";
import { Input } from "~/components/ui/atoms/input";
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
import { isImeComposing } from "~/lib/keyboard";

export type VersionTitleDialogResult = {
  versionTitle: string;
};

export type VersionTitleDialogProps = {
  open: boolean;
  mode: "save" | "rename";
  placeholder?: string;
  initialValue?: string;
  saving?: boolean;
  onSave: (result: VersionTitleDialogResult) => void;
  onCancel: () => void;
};

export function VersionTitleDialog({
  open,
  mode,
  placeholder = "v1",
  initialValue = "",
  saving = false,
  onSave,
  onCancel,
}: VersionTitleDialogProps) {
  const { t } = useTranslation("common");
  const hintId = useId();
  const versionTitleRef = useRef<HTMLInputElement>(null);
  const [versionTitleDraft, setVersionTitleDraft] = useState(initialValue);
  // Seed the draft each time the dialog opens, and only then, so a parent
  // re-render cannot wipe what is being typed.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setVersionTitleDraft(initialValue);
  }

  const isSave = mode === "save";
  const heading = isSave ? t("agent.saveVersion", "Save version") : t("agent.renameVersion", "Rename version");
  const hint = isSave
    ? t("agent.saveVersionHint", "Optionally label this snapshot in version history.")
    : t("agent.renameVersionHint", "Choose a label for this version in the version history.");

  function handleSave() {
    if (isSave) {
      onSave({ versionTitle: versionTitleDraft.trim() });
      return;
    }
    const versionTitle = versionTitleDraft.trim();
    if (!versionTitle) return;
    onSave({ versionTitle });
  }

  const canConfirmSave = isSave ? true : versionTitleDraft.trim().length > 0;

  return (
    <Modal open={open} onOpenChange={(next) => !next && onCancel()}>
      <ModalContent
        size="xs"
        busy={saving}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const input = versionTitleRef.current;
          input?.focus();
          input?.select();
          // A disabled field (opened mid-save) cannot take focus; keep it inside the dialog.
          if (document.activeElement !== input) (event.currentTarget as HTMLElement).focus();
        }}
      >
        <ModalHeader icon={Tag} className="pb-2">
          <ModalTitle>{heading}</ModalTitle>
          <ModalDescription>{hint}</ModalDescription>
        </ModalHeader>

        <ModalBody className="pb-4 pt-4">
          <Field label={t("agent.versionTitle", "Version title")}>
            <Input
              ref={versionTitleRef}
              type="text"
              value={versionTitleDraft}
              onChange={(e) => setVersionTitleDraft(e.target.value)}
              placeholder={placeholder}
              disabled={saving}
              aria-describedby={isSave ? hintId : undefined}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !isImeComposing(e)) {
                  e.preventDefault();
                  if (canConfirmSave && !saving) handleSave();
                }
              }}
            />
          </Field>
          {isSave ? (
            <p id={hintId} className="mt-1.5 text-small text-[var(--text-muted)]">
              {t("version.leaveBlankDefault", { placeholder, defaultValue: "Leave blank for the default ({{placeholder}})." })}
            </p>
          ) : null}
        </ModalBody>

        <ModalFooter className="mt-0">
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            {t("common.cancel", "Cancel")}
          </Button>
          <Button onClick={handleSave} disabled={!canConfirmSave} isLoading={saving}>
            {saving ? t("common.saving", "Saving…") : t("common.save", "Save")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
