import { useRef } from "react";
import { Eye, Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/atoms/button";
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";

export interface AgentCreateDraftDialogProps {
  open: boolean;
  agentName: string;
  onCreate: () => void;
  /** When set, offers viewing the draft this agent was published from. */
  onViewDraft?: () => void;
  onCancel: () => void;
}

/** Confirm before forking a draft from a published agent: published agents
 *  are immutable snapshots, so editing always starts a draft. */
export function AgentCreateDraftDialog({
  open,
  agentName,
  onCreate,
  onViewDraft,
  onCancel,
}: AgentCreateDraftDialogProps) {
  const { t } = useTranslation("common");
  const createRef = useRef<HTMLButtonElement>(null);

  return (
    <Modal open={open} onOpenChange={(next) => !next && onCancel()}>
      <ModalContent size="sm" initialFocus={createRef}>
        <ModalHeader icon={Pencil}>
          <ModalTitle>{t("agent.editAgentQuestion", "Edit {{name}}?", { name: agentName })}</ModalTitle>
          <ModalDescription>
            {t(
              "agent.editAgentDesc",
              "Published agents are read-only snapshots. Editing creates a new draft from the current settings; the published agent stays live until you publish the draft.",
            )}
          </ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <Button variant="secondary" onClick={onCancel}>
            {t("common.cancel", "Cancel")}
          </Button>
          {onViewDraft ? (
            <Button variant="outline" leftIcon={<Eye className="size-4" strokeWidth={2} aria-hidden />} onClick={onViewDraft}>
              {t("agent.viewDraft", "View draft")}
            </Button>
          ) : null}
          <Button ref={createRef} onClick={onCreate}>
            {t("agent.createDraft", "Create draft")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
