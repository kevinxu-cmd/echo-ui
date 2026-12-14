import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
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

/** Discard the draft's uncommitted changes. */
export function AgentAbandonConfirm({
  open,
  agentName,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  agentName: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => !next && onCancel()}
      tone="destructive"
      icon={Lucide.Trash2}
      title={t("agent.discardChangesTitle", "Discard changes?")}
      description={t("agent.discardChangesDesc", { name: agentName })}
      confirmLabel={t("agent.discardChanges", "Discard changes")}
      onConfirm={onConfirm}
    />
  );
}

/** The route blocker: leaving with unsaved changes. Every dismissal means Stay. */
export function UnsavedChangesDialog({
  onLeave,
  onStay,
}: {
  onLeave: (dontShowAgain: boolean) => void;
  onStay: () => void;
}) {
  const { t } = useTranslation();
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const stayRef = useRef<HTMLButtonElement>(null);
  return (
    <Modal open onOpenChange={(next) => !next && onStay()}>
      {/* Stay is the safe answer, so a stray Enter keeps the edits. */}
      <ModalContent size="xs" className="max-w-[400px]" hideClose initialFocus={stayRef}>
        <ModalHeader>
          <ModalTitle>{t("agent.unsavedChangesTitle", "Unsaved changes")}</ModalTitle>
          <ModalDescription>
            {t("agent.unsavedChangesDesc", "You have unsaved changes that will be lost if you leave this page.")}
          </ModalDescription>
        </ModalHeader>
        <ModalFooter divider={false} className="justify-between">
          <label className="flex cursor-pointer items-center gap-2 text-small font-medium text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="size-3.5 rounded border-[var(--border-subtle)] accent-[var(--text-primary)]"
            />
            {t("agent.dontShowAgain", "Don't show again")}
          </label>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onLeave(dontShowAgain)}>
              {t("agent.leavePage", "Leave")}
            </Button>
            <Button ref={stayRef} onClick={onStay}>
              {t("agent.stayOnPage", "Stay")}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** Saving over versions committed after the one being edited. */
export function VersionConflictDialog({
  open,
  onOverwrite,
  onNewDraft,
  onCancel,
}: {
  open: boolean;
  onOverwrite: () => void;
  onNewDraft: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onOpenChange={(next) => !next && onCancel()}>
      <ModalContent size="sm">
        <ModalHeader icon={Lucide.GitBranch} tone="warning">
          <ModalTitle>{t("agent.newerChanges")}</ModalTitle>
          <ModalDescription>{t("agent.descendantVersions")}</ModalDescription>
        </ModalHeader>

        <ModalBody className="flex flex-col gap-2">
          <Button
            variant="outline"
            size="md"
            onClick={onOverwrite}
            className="group h-auto w-full justify-between gap-2 rounded-[10px] border-[var(--border-subtle)] px-3 py-2.5 text-left ease-standard hover:border-[var(--border-default)]"
          >
            <span className="flex min-w-0 flex-col">
              <span className="flex min-w-0 items-center gap-1.5">
                <Lucide.Trash2
                  className="size-3.5 shrink-0 text-[var(--accent-red)]"
                  strokeWidth={2.5}
                  aria-hidden
                />
                <span className="text-small font-medium text-[var(--text-primary)]">
                  {t("agent.replaceVersions")}
                </span>
              </span>
              <span className="mt-0.5 pl-5 text-[11px] text-[var(--text-muted)]">
                {t("agent.replaceVersionsDesc")}
              </span>
            </span>
            <Lucide.ArrowRight
              className="size-4 shrink-0 text-[var(--text-disabled)] transition-colors duration-base ease-standard group-hover:text-[var(--text-primary)]"
              strokeWidth={2}
              aria-hidden
            />
          </Button>

          <Button
            variant="outline"
            size="md"
            onClick={onNewDraft}
            className="group h-auto w-full justify-between gap-2 rounded-[10px] border-[var(--border-subtle)] px-3 py-2.5 text-left ease-standard hover:border-[var(--border-default)]"
          >
            <span className="flex min-w-0 flex-col">
              <span className="flex min-w-0 items-center gap-1.5">
                <Lucide.Plus
                  className="size-3.5 shrink-0 text-[var(--text-secondary)]"
                  strokeWidth={2.5}
                  aria-hidden
                />
                <span className="text-small font-medium text-[var(--text-primary)]">
                  {t("agent.startNewDraft")}
                </span>
              </span>
              <span className="mt-0.5 pl-5 text-[11px] text-[var(--text-muted)]">
                {t("agent.startNewDraftDesc")}
              </span>
            </span>
            <Lucide.ArrowRight
              className="size-4 shrink-0 text-[var(--text-disabled)] transition-colors duration-base ease-standard group-hover:text-[var(--text-primary)]"
              strokeWidth={2}
              aria-hidden
            />
          </Button>
        </ModalBody>

        <ModalFooter>
          <Button variant="secondary" onClick={onCancel}>
            {t("agent.cancel")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** Visibility applies to every version in the draft, so a multi-version draft asks first. */
export function ScopeChangeConfirm({
  open,
  saving,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  saving: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => !next && onCancel()}
      tone="warning"
      icon={Lucide.Eye}
      size="xs"
      busy={saving}
      title={t("agent.changeVisibilityTitle", "Change visibility?")}
      description={t(
        "agent.changeVisibilityDesc",
        "Changing visibility applies to all versions in this draft, not just the current one.",
      )}
      confirmLabel={t("agent.changeVisibility", "Change visibility")}
      onConfirm={onConfirm}
    />
  );
}
