import { useRef } from "react";
import * as Lucide from "lucide-react";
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
} from "~/components/ui/organisms/modal";

export interface AgentForkDialogProps {
  open: boolean;
  agentName: string;
  onStartNew: () => void;
  onViewOriginal?: () => void;
  showViewOriginal?: boolean;
  onCancel: () => void;
}

export function AgentForkDialog({
  open,
  agentName,
  onStartNew,
  onViewOriginal,
  showViewOriginal = true,
  onCancel,
}: AgentForkDialogProps) {
  const { t } = useTranslation("common");
  const startRef = useRef<HTMLButtonElement>(null);

  return (
    <Modal open={open} onOpenChange={(next) => !next && onCancel()}>
      <ModalContent size="sm" initialFocus={startRef}>
        <ModalHeader icon={Lucide.GitFork}>
          <ModalTitle>{agentName}</ModalTitle>
          <ModalDescription>
            {showViewOriginal
              ? t("agent.forkDescWithView", "This agent belongs to another user. You can start a new draft using its current settings, or review the draft version first.")
              : t("agent.forkDesc", "This agent belongs to another user. You can start a new draft using its current settings.")}
          </ModalDescription>
        </ModalHeader>

        <ModalBody className="flex flex-col gap-2">
          <Button
            ref={startRef}
            variant="outline"
            size="md"
            onClick={onStartNew}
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
                  {t("agent.startNewDraft", "Start a new draft with these settings")}
                </span>
              </span>
              <span className="mt-0.5 pl-5 text-[11px] text-[var(--text-muted)]">
                {t("agent.startNewDraftHint", "Creates your own draft using this agent as a starting point")}
              </span>
            </span>
            <Lucide.ArrowRight
              className="size-4 shrink-0 text-[var(--text-disabled)] transition-colors duration-base ease-standard group-hover:text-[var(--text-primary)]"
              strokeWidth={2}
              aria-hidden
            />
          </Button>

          {showViewOriginal && onViewOriginal ? (
            <Button
              variant="outline"
              size="md"
              onClick={onViewOriginal}
              className="group h-auto w-full justify-between gap-2 rounded-[10px] border-[var(--border-subtle)] px-3 py-2.5 text-left ease-standard hover:border-[var(--border-default)]"
            >
              <span className="flex min-w-0 flex-col">
                <span className="flex min-w-0 items-center gap-1.5">
                  <Lucide.Eye
                    className="size-3.5 shrink-0 text-[var(--text-secondary)]"
                    strokeWidth={2.5}
                    aria-hidden
                  />
                  <span className="text-small font-medium text-[var(--text-primary)]">
                    {t("agent.reviewDraftFirst", "Review the draft version first")}
                  </span>
                </span>
                <span className="mt-0.5 pl-5 text-[11px] text-[var(--text-muted)]">
                  {t("agent.reviewDraftFirstHint", "See the settings in a draft before deciding")}
                </span>
              </span>
              <Lucide.ArrowRight
                className="size-4 shrink-0 text-[var(--text-disabled)] transition-colors duration-base ease-standard group-hover:text-[var(--text-primary)]"
                strokeWidth={2}
                aria-hidden
              />
            </Button>
          ) : null}
        </ModalBody>

        <ModalFooter>
          <Button variant="secondary" onClick={onCancel}>
            {t("common.cancel", "Cancel")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
