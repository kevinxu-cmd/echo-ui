import { useCallback, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Check, Copy, GitBranch, UploadCloud } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { Callout } from "~/components/ui/molecules/callout";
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
import {
  ConnectorFilePicker,
  type BrowseEntry,
  type ConnectorConnection,
} from "~/components/workflow/run/connector-file-picker";
import { workflowWebhookCurl } from "~/lib/workflow-api-invoke";
import type { WorkflowFileRunInput } from "~/lib/workflow-file-run-input";
import { PublishIdentityBody, usePublishIdentityState, type PublishIdentity } from "~/components/library/publish-identity-body";

const MICRO_LABEL = "text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]";
const CODE_BLOCK =
  "mt-1 block select-all break-all rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-2 font-mono text-[11px] leading-[1.5] text-[var(--text-primary)]";

/** One-time reveal of webhook endpoint + secret (draft generate or publish mint). */
export function WebhookUrlMintedDialog({
  url,
  secret,
  copied,
  mode,
  onCopy,
  onClose,
}: {
  url: string;
  secret: string;
  copied: boolean;
  mode: "draft" | "publish";
  onCopy: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const curl = workflowWebhookCurl(url, { secretPlaceholder: secret });
  const isDraft = mode === "draft";
  return (
    <Modal open onOpenChange={(next) => !next && onClose()}>
      {/* The secret is shown once: a stray click outside must not throw it away. */}
      <ModalContent size="xs" onInteractOutside={(event) => event.preventDefault()}>
        <ModalHeader>
          <ModalTitle>{isDraft ? t("workflow.webhookSecretReady") : t("workflow.publishedWebhookReady")}</ModalTitle>
          <ModalDescription>
            <Trans
              i18nKey="workflow.webhookDialog.description"
              defaults="Your other system sends a POST request to this address, with the secret in the <code>x-webhook-secret</code> header. The secret tells us which workflow to run. Any JSON it sends in the request body is passed to the workflow as its input."
              components={{ code: <code className="font-mono" /> }}
            />
            {isDraft ? ` ${t("workflow.webhookDialog.carriesOver", "This secret carries over when you publish.")}` : null}
          </ModalDescription>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-2">
          <Callout
            tone="danger"
            className="mb-1"
            title={
              isDraft
                ? t(
                    "workflow.webhookDialog.copyNowDraft",
                    "Copy the secret now; it is shown only once. Regenerate anytime from the webhook panel.",
                  )
                : t(
                    "workflow.webhookDialog.copyNowPublished",
                    "Copy the secret now; it is shown only once. You can rotate it later from the published page.",
                  )
            }
          />
          <div>
            <p className={MICRO_LABEL}>{t("workflow.endpointUrl", "Endpoint URL")}</p>
            <code className={CODE_BLOCK}>{url}</code>
          </div>
          <div>
            <p className={MICRO_LABEL}>{t("workflow.secretKey", "Secret key")}</p>
            <code className={CODE_BLOCK}>{secret}</code>
          </div>
          <div>
            <p className={MICRO_LABEL}>{t("workflow.example", "Example")}</p>
            <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-2 font-mono text-[11px] leading-[1.45] text-[var(--text-primary)]">
              {curl}
            </pre>
          </div>
        </ModalBody>
        <ModalFooter divider={false}>
          <Button
            variant="outline"
            size="sm"
            onClick={onCopy}
            leftIcon={
              copied ? (
                <Check className="size-3.5" strokeWidth={2} aria-hidden />
              ) : (
                <Copy className="size-3.5" strokeWidth={2} aria-hidden />
              )
            }
          >
            {copied ? t("workflow.webhookDialog.copiedCurl", "Copied curl") : t("workflow.webhookDialog.copyCurl", "Copy curl")}
          </Button>
          <Button onClick={onClose}>
            {isDraft ? t("workflow.done", "Done") : t("workflow.webhookDialog.continue", "Continue to workflow")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** The publish dialog for the editor and the library, with a validation-errors list
 *  for the 422 strict-DAG response (`{ detail, errors: [...] }`). */
export function WorkflowPublishDialog({
  open,
  workflowName,
  publishing,
  errors,
  onPublish,
  onCancel,
  identity = null,
  description,
  onCloseAutoFocus,
}: {
  open: boolean;
  workflowName: string;
  publishing: boolean;
  errors: string[];
  /** `name` is set when the person renamed it in the dialog: commit that name, then publish. */
  onPublish: (options: { name?: string }) => void;
  onCancel: () => void;
  /**
   * What this publish sits beside (an earlier publish of the draft, or another
   * workflow with the name). Passed only with the `publish-clash` flag on. Never blocks.
   */
  identity?: PublishIdentity | null;
  /** Replaces the default description (the library words it for a draft row). */
  description?: string;
  /** Where focus goes once the dialog has closed; call `preventDefault` to place it yourself. */
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const { t } = useTranslation();
  const missingName = !workflowName.trim();
  const state = usePublishIdentityState(identity, open);

  return (
    <Modal open={open} onOpenChange={(next) => !next && onCancel()}>
      {/* Starts on the panel, as the old shell did: a stray Enter must not publish. */}
      <ModalContent size="xs" busy={publishing} initialFocus="content" onCloseAutoFocus={onCloseAutoFocus}>
        <ModalHeader icon={UploadCloud}>
          <ModalTitle>{t("workflow.publishWorkflow", "Publish workflow")}</ModalTitle>
          <ModalDescription>
            {identity
              ? t("publishIdentity.descWorkflow", "Adds a new workflow to the library. Nothing already published changes.")
              : (description ??
                t(
                  "workflow.publishDialog.description",
                  "Publishes a new workflow from this draft. The draft stays editable for future changes.",
                ))}
          </ModalDescription>
        </ModalHeader>

        <ModalBody className="flex flex-col gap-3">
          {missingName ? (
            <Callout tone="warning">{t("workflow.nameBeforePublishing", "Name the workflow before publishing.")}</Callout>
          ) : null}

          {identity?.clash && !missingName ? <PublishIdentityBody identity={identity} kind="workflow" state={state} /> : null}

          {errors.length > 0 ? (
            <Callout tone="danger" title={t("workflow.publishDialog.cannotPublishYet", "The workflow can’t be published yet")}>
              <ul className="m-0 flex list-disc flex-col gap-0.5 pl-4">
                {errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </Callout>
          ) : null}

          {identity?.clash?.kind === "republish" && !missingName ? null : (
            <div className="flex items-center gap-1.5 rounded-[8px] bg-[var(--bg-tertiary)] px-2.5 py-2 text-small text-[var(--text-secondary)]">
              <GitBranch className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
              {t("workflow.fromDraft", "From draft")}
              <strong className="font-semibold text-[var(--text-primary)]">
                {workflowName || t("workflow.untitledDraft", "Untitled Draft")}
              </strong>
              {identity?.versionLabel ? <span className="text-[var(--text-muted)]">· {identity.versionLabel}</span> : null}
            </div>
          )}
        </ModalBody>

        <ModalFooter>
          <Button variant="secondary" onClick={onCancel} disabled={publishing}>
            {t("workflow.cancel", "Cancel")}
          </Button>
          <Tooltip
            label={missingName ? t("workflow.publishDialog.finishRequirements", "Finish the requirements above to publish") : undefined}
          >
            <Button
              disabled={missingName || state.blankName}
              isLoading={publishing}
              onClick={() => onPublish(state.renamed ? { name: state.renamed } : {})}
            >
              {publishing ? t("workflow.publishing", "Publishing…") : (state.buttonLabel ?? t("workflow.publish", "Publish"))}
            </Button>
          </Tooltip>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

type DownloadConnectorFile = (
  connectionId: string,
  fileId: string,
  fileName: string,
  mimeType: string,
) => Promise<WorkflowFileRunInput | null>;

/**
 * The pre-run file picker's promise contract: `pick()` resolves exactly once,
 * with the chosen file, or with null for every way of backing out (Escape, the
 * X, an outside press, the picker's own Cancel, a failed download). With no
 * storage connections it goes straight to the device's file chooser.
 */
export function usePreRunFilePicker({
  hasConnections,
  pickLocal,
  downloadConnectorFile,
}: {
  hasConnections: boolean;
  pickLocal: () => Promise<WorkflowFileRunInput | null>;
  downloadConnectorFile: DownloadConnectorFile;
}) {
  const [open, setOpen] = useState(false);
  const resolverRef = useRef<((file: WorkflowFileRunInput | null) => void) | null>(null);

  const settle = useCallback((file: WorkflowFileRunInput | null) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    resolve?.(file);
  }, []);

  const pick = useCallback((): Promise<WorkflowFileRunInput | null> => {
    if (!hasConnections) return pickLocal();
    // A run started from canvas fullscreen would open the dialog where nothing outside the canvas paints.
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setOpen(true);
    });
  }, [hasConnections, pickLocal]);

  const onChooseLocal = useCallback(async () => {
    setOpen(false);
    settle(await pickLocal());
  }, [pickLocal, settle]);

  const onSelectFile = useCallback(
    async (connectionId: string, fileId: string, fileName: string, mimeType: string) => {
      const file = await downloadConnectorFile(connectionId, fileId, fileName, mimeType);
      // A failed download has already said why; the picker's own close then settles with null.
      if (!file) return;
      setOpen(false);
      settle(file);
    },
    [downloadConnectorFile, settle],
  );

  const onClose = useCallback(() => {
    setOpen(false);
    settle(null);
  }, [settle]);

  return { pick, dialog: { open, onChooseLocal, onSelectFile, onClose } };
}

/** Before a run of a workflow with a file-upload trigger: a local file or one from connected storage. */
export function PreRunFileDialog({
  open,
  connections,
  onBrowse,
  onChooseLocal,
  onSelectFile,
  onClose,
}: {
  open: boolean;
  connections: ConnectorConnection[];
  onBrowse: (connectionId: string, path: string) => Promise<BrowseEntry[]>;
  onChooseLocal: () => void;
  onSelectFile: (connectionId: string, fileId: string, fileName: string, mimeType: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    // Every dismissal (Escape, the X, an outside press) goes through onClose, which settles the run's
    // promise with null; the programmatic closes after a pick do not call onOpenChange.
    <Modal open={open} onOpenChange={(next) => !next && onClose()}>
      <ModalContent size="xs">
        <ModalHeader>
          <ModalTitle>{t("workflow.preRunFile.title", "Upload a file")}</ModalTitle>
          <ModalDescription>
            {t(
              "workflow.preRunFile.description",
              "Choose a file from your device or connected storage to start this workflow.",
            )}
          </ModalDescription>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-4 pb-5">
          <Button onClick={onChooseLocal}>{t("workflow.preRunFile.chooseLocal", "Choose local file")}</Button>
          <div className="rounded-[10px] border border-solid border-border-subtle bg-[var(--bg-secondary)] p-3">
            <ConnectorFilePicker
              connections={connections}
              onBrowse={onBrowse}
              onSelectFile={onSelectFile}
              onClose={onClose}
            />
          </div>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
