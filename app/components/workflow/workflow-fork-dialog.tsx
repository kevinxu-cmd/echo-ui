import { useRef, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";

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

export interface WorkflowForkDialogProps {
  open: boolean;
  workflowName: string;
  onStartNew: () => void;
  onViewOriginal?: () => void;
  showViewOriginal?: boolean;
  onCancel: () => void;
}

const OPTION_CLASS =
  "group h-auto w-full justify-between gap-2 rounded-[10px] border-[var(--border-subtle)] px-3 py-2.5 text-left hover:border-[var(--border-default)]";

/** Fork a published workflow as your own draft, regardless of ownership.
 *  Mirrors `AgentForkDialog`. */
export function WorkflowForkDialog({
  open,
  workflowName,
  onStartNew,
  onViewOriginal,
  showViewOriginal = true,
  onCancel,
}: WorkflowForkDialogProps) {
  const { t } = useTranslation("common");
  const startRef = useRef<HTMLButtonElement>(null);
  // The host clears its target as the dialog closes; keep the last copy on
  // screen while the exit motion plays.
  const withReview = showViewOriginal && onViewOriginal != null;
  const [shown, setShown] = useState({ workflowName, withReview });
  if (open && (shown.workflowName !== workflowName || shown.withReview !== withReview)) {
    setShown({ workflowName, withReview });
  }

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <ModalContent size="sm" initialFocus={startRef}>
        <ModalHeader icon={Lucide.GitFork}>
          <ModalTitle>{shown.workflowName}</ModalTitle>
          <ModalDescription>
            {shown.withReview ? t("workflow.fork.descriptionWithReview") : t("workflow.fork.description")}
          </ModalDescription>
        </ModalHeader>

        <ModalBody className="flex flex-col gap-2">
          <ForkOption
            ref={startRef}
            icon={Lucide.Plus}
            label={t("workflow.fork.startNewDraft")}
            hint={t("workflow.fork.startNewDraftHint")}
            onClick={onStartNew}
          />
          {shown.withReview ? (
            <ForkOption
              icon={Lucide.Eye}
              label={t("workflow.fork.reviewDraftFirst")}
              hint={t("workflow.fork.reviewDraftHint")}
              onClick={onViewOriginal}
            />
          ) : null}
        </ModalBody>

        <ModalFooter>
          <Button variant="secondary" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function ForkOption({
  ref,
  icon: Icon,
  label,
  hint,
  onClick,
}: {
  ref?: Ref<HTMLButtonElement>;
  icon: Lucide.LucideIcon;
  label: string;
  hint: string;
  onClick?: () => void;
}) {
  return (
    <Button ref={ref} variant="outline" onClick={onClick} className={OPTION_CLASS}>
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <Icon className="size-3.5 shrink-0 text-[var(--text-secondary)]" strokeWidth={2.5} aria-hidden />
          <span className="text-small font-medium text-[var(--text-primary)]">{label}</span>
        </span>
        <span className="mt-0.5 pl-5 text-[11px] text-[var(--text-disabled)]">{hint}</span>
      </span>
      <Lucide.ArrowRight
        className="size-4 shrink-0 text-[var(--text-disabled)] transition-colors duration-base ease-standard group-hover:text-[var(--text-primary)]"
        strokeWidth={2}
        aria-hidden
      />
    </Button>
  );
}
