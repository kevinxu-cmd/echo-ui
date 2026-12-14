import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/atoms/button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  type ModalContentProps,
} from "~/components/ui/organisms/modal";

export type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: ReactNode;
  /** Defaults to the translated "Cancel". */
  cancelLabel?: ReactNode;
  /**
   * `destructive` reddens the confirm button and the icon tile and starts focus on Cancel;
   * `warning` turns only the tile yellow.
   */
  tone?: "default" | "warning" | "destructive";
  /**
   * Start focus on Cancel, as a destructive confirm does, for one that is not styled as
   * destructive but still cannot be taken back (restoring a version over unsaved edits).
   */
  startOnCancel?: boolean;
  /** Optional 36px header tile. */
  icon?: LucideIcon;
  size?: ModalContentProps["size"];
  /** Busy state the caller already tracks (a fetcher, say), on top of a pending onConfirm. */
  busy?: boolean;
  /**
   * May return a promise: the dialog then stays open and busy until it settles, closes
   * when it resolves, and shows an error and re-enables its buttons when it rejects.
   */
  onConfirm: () => void | Promise<unknown>;
  /** Extra body content under the header. */
  children?: ReactNode;
};

/**
 * A `Modal` that asks one question before an action goes ahead: a title, an
 * optional description, and a Cancel and a confirm button.
 *
 * Label the confirm button with the action, such as "Delete file", not "OK".
 * `tone="destructive"` turns the confirm button red and starts focus on
 * Cancel, for an action that cannot be undone; `tone="warning"` only colors
 * the icon tile. Set `startOnCancel` for an action that is not styled as
 * destructive but still cannot be taken back.
 *
 * `onConfirm` may return a promise. The dialog then stays open and busy until
 * it settles, closes when it resolves, and shows an error and re-enables its
 * buttons when it rejects.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = "default",
  startOnCancel = tone === "destructive",
  icon,
  size = "xs",
  busy = false,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  const { t } = useTranslation("common");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const destructive = tone === "destructive";
  const isBusy = busy || pending;
  // Set once a confirm went through, until the dialog opens again: the panel is still on
  // screen for its exit, and a double click or a second Enter must not confirm twice.
  const confirmedRef = useRef(false);

  useEffect(() => {
    if (open) confirmedRef.current = false;
  }, [open]);

  // The confirm button was disabled while pending, which drops focus; hand it back for a retry.
  useEffect(() => {
    if (failed) confirmRef.current?.focus();
  }, [failed]);

  const close = () => {
    setFailed(false);
    onOpenChange(false);
  };

  const confirm = async () => {
    if (confirmedRef.current) return;
    setFailed(false);
    setPending(true);
    try {
      await onConfirm();
      confirmedRef.current = true;
      onOpenChange(false);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      {/* The safe action takes focus on a destructive confirm, so a stray Enter cancels. */}
      <ModalContent size={size} busy={isBusy} initialFocus={startOnCancel ? cancelRef : confirmRef}>
        <ModalHeader icon={icon} tone={tone}>
          <ModalTitle>{title}</ModalTitle>
          {description ? <ModalDescription>{description}</ModalDescription> : null}
        </ModalHeader>
        {children || failed ? (
          <ModalBody className="flex flex-col gap-3">
            {children}
            {failed ? (
              <p role="alert" className="text-small text-[var(--accent-red)]">
                {t("ui.confirmDialog.error")}
              </p>
            ) : null}
          </ModalBody>
        ) : null}
        <ModalFooter>
          <Button ref={cancelRef} variant="secondary" disabled={isBusy} onClick={close}>
            {cancelLabel ?? t("common.cancel")}
          </Button>
          <Button
            ref={confirmRef}
            variant={destructive ? "destructive" : "primary"}
            isLoading={isBusy}
            onClick={() => void confirm()}
          >
            {confirmLabel}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
