import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye, Pencil } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";

export interface WorkflowCreateDraftDialogProps {
  open: boolean;
  workflowName: string;
  onCreate: () => void;
  /** When set, offers viewing the draft this workflow was published from. */
  onViewDraft?: () => void;
  onCancel: () => void;
}

/** Confirm before forking a draft from a published workflow - published workflows
 *  are immutable snapshots, so editing always starts a draft. Mirrors
 *  `AgentCreateDraftDialog`. */
export function WorkflowCreateDraftDialog({
  open,
  workflowName,
  onCreate,
  onViewDraft,
  onCancel,
}: WorkflowCreateDraftDialogProps) {
  const { t } = useTranslation("common");
  const createRef = useRef<HTMLButtonElement>(null);
  // The host clears its target as the dialog closes; keep the last copy on
  // screen while the exit motion plays.
  const [shown, setShown] = useState({ workflowName, canViewDraft: onViewDraft != null });
  if (open && (shown.workflowName !== workflowName || shown.canViewDraft !== (onViewDraft != null))) {
    setShown({ workflowName, canViewDraft: onViewDraft != null });
  }

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <ModalContent size="sm" initialFocus={createRef}>
        <ModalHeader icon={Pencil}>
          <ModalTitle>{t("workflow.dialog.editTitle", { name: shown.workflowName })}</ModalTitle>
          <ModalDescription>{t("workflow.dialog.editDescription")}</ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <Button variant="secondary" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
          {shown.canViewDraft ? (
            <Button variant="outline" leftIcon={<Eye className="size-4" strokeWidth={2} aria-hidden />} onClick={onViewDraft}>
              {t("workflow.dialog.viewDraft")}
            </Button>
          ) : null}
          <Button ref={createRef} onClick={onCreate}>
            {t("workflow.dialog.createDraft")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
