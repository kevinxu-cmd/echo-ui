/**
 * The wiring detail the evaluating reader never needs: endpoint URL, secret
 * state, and a curl example, behind "Set up trigger" (design doc section 2.2).
 * The plaintext secret only ever appears in the route's one-time rotate dialog.
 *
 * Lives at route level rather than inside the Overview page: the Overview's
 * start row was removed, and this is the only surface for the *published*
 * workflow's live secret (the editor's Regenerate acts on the draft's), so it
 * hangs off the header menu and stays reachable from any tab.
 */

import { useTranslation } from "react-i18next";
import { Copy, RotateCcw } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";
import { workflowWebhookCurl } from "~/lib/workflow-api-invoke";

const MICRO_LABEL = "text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]";

export function SetUpTriggerDialog({
  webhookUrl,
  webhookTokenRedacted,
  hasWebhookToken,
  canWrite,
  onCopyUrl,
  onRotate,
  onClose,
}: {
  webhookUrl: string;
  webhookTokenRedacted: string | null;
  hasWebhookToken: boolean;
  canWrite: boolean;
  onCopyUrl: () => void;
  onRotate: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("common");
  const curl = workflowWebhookCurl(webhookUrl);
  return (
    <Modal open onOpenChange={(next) => !next && onClose()}>
      <ModalContent size="xs">
        <ModalHeader>
          <ModalTitle>{t("workflow.setupWebhookTrigger", "Set up the webhook trigger")}</ModalTitle>
          <ModalDescription>
            {t(
              "workflow.webhookPostDesc",
              "Your other system sends a POST request to this address, with the secret in the x-webhook-secret header. The secret tells us which workflow to run. Any JSON it sends in the request body is passed to the workflow as its input.",
            )}
          </ModalDescription>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-2">
          <div>
            <p className={MICRO_LABEL}>{t("workflow.endpointUrl", "Endpoint URL")}</p>
            <code className="mt-1 block select-all break-all rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-2 font-mono text-[11px] leading-[1.5] text-[var(--text-primary)]">
              {webhookUrl}
            </code>
          </div>
          <div>
            <p className={MICRO_LABEL}>{t("workflow.secretKey", "Secret key")}</p>
            <p className="mt-1 text-small font-medium text-[var(--text-secondary)]">
              {hasWebhookToken
                ? `${webhookTokenRedacted ?? "••••••••"} · ${t("workflow.regenerateToReveal", "regenerate to reveal a new one")}`
                : t("workflow.noSecretMintedYet", "No secret minted yet.")}
            </p>
          </div>
          <div>
            <p className={MICRO_LABEL}>{t("workflow.example", "Example")}</p>
            <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-2 font-mono text-[11px] leading-[1.45] text-[var(--text-primary)]">
              {curl}
            </pre>
          </div>
        </ModalBody>
        <ModalFooter divider={false} className="flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={onCopyUrl}
            leftIcon={<Copy className="size-3.5" strokeWidth={2} aria-hidden />}
          >
            {t("workflow.copyUrl", "Copy URL")}
          </Button>
          <Tooltip label={canWrite ? undefined : t("workflow.onlyEditorsCanRotate", "Only editors can rotate the webhook secret")}>
            <Button
              variant="outline"
              size="sm"
              onClick={onRotate}
              disabled={!canWrite}
              leftIcon={<RotateCcw className="size-3.5" strokeWidth={2} aria-hidden />}
            >
              {t("workflow.regenerateSecret", "Regenerate secret")}
            </Button>
          </Tooltip>
          <Button onClick={onClose}>{t("workflow.done", "Done")}</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
