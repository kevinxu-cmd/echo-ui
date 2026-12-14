/**
 * Confirmation for a whole-conversation rerun (design §4.10).
 *
 * A conversation rerun spends one model call per user turn without any further
 * keystroke, so it is the one rerun path that asks first. The dialog states the
 * turn count, the target agent, and that the original thread is untouched,
 * because those are exactly the three things someone needs to not regret the
 * click. A single-prompt rerun stays unconfirmed - it costs one call and lands
 * in the composer unsent.
 */
import { RefreshCw } from "lucide-react";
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

export type ChatRerunConfirmProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The agent the conversation reruns in. */
  agentName: string;
  /** The title of the thread the rerun replays. */
  sourceTitle: string;
  /** The number of prompts the replay sends, one model call each. */
  turnCount: number;
  /** Called when the reader clicks Rerun. */
  onConfirm: () => void;
};

/**
 * The confirmation before rerunning a whole conversation in another agent. It
 * names the agent, the thread it replays, and the number of prompts, which is
 * also the number of model calls, and says that the original thread is not
 * changed.
 *
 * A conversation rerun sends every prompt with no further input, which is why
 * it asks first. `open` and `onOpenChange` control it, and Rerun calls
 * `onConfirm`.
 */
export function ChatRerunConfirm({
  open,
  onOpenChange,
  agentName,
  sourceTitle,
  turnCount,
  onConfirm,
}: ChatRerunConfirmProps) {
  const { t } = useTranslation("common");
  const turns = t("chat.rerun.promptCount", { count: turnCount, defaultValue: "{{count}} prompts" });
  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent size="sm">
        <ModalHeader>
          <ModalTitle>{t("chat.rerun.confirmTitle", { agent: agentName, defaultValue: "Rerun in {{agent}}?" })}</ModalTitle>
          <ModalDescription>
            {t("chat.rerun.confirmDesc", {
              turns,
              source: sourceTitle,
              defaultValue:
                "Replays {{turns}} from \"{{source}}\" in a new thread, one turn at a time. The original thread is not changed.",
            })}
          </ModalDescription>
        </ModalHeader>
        <ModalBody>
          <p className="text-small text-[var(--text-muted)]">
            {t("chat.rerun.confirmCost", {
              turns,
              calls: t("chat.rerun.modelCalls", { count: turnCount, defaultValue: "{{count}} model calls" }),
              defaultValue: "{{turns}} means {{calls}}. You can stop the replay at any point.",
            })}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t("common.cancel", "Cancel")}
          </Button>
          <Button
            onClick={onConfirm}
            leftIcon={<RefreshCw className="size-4" strokeWidth={2} aria-hidden />}
          >
            {t("chat.rerun.confirm", "Rerun")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
