import { useRef } from "react";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";

import { PublishIdentityBody, usePublishIdentityState, type PublishIdentity } from "~/components/library/publish-identity-body";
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

export type PublishReadinessItem = { id: string; label: string; met: boolean };

export interface AgentPublishDialogProps {
  open: boolean;
  agentName: string;
  readiness: PublishReadinessItem[];
  /** True while the publish request is in flight - it can take a while
   *  server-side, so the dialog stays up saying so instead of closing into
   *  a silent page. Dismissal is disabled: the POST cannot be cancelled. */
  publishing?: boolean;
  /** `name` is set when the person renamed it in the dialog: commit that name, then publish. */
  onPublish: (options: { name?: string }) => void;
  onCancel: () => void;
  /**
   * What this publish sits beside (an earlier publish of the draft, or another
   * agent with the name). Passed only with the `publish-clash` flag on. Never blocks.
   */
  identity?: PublishIdentity | null;
  /** Where focus goes once the dialog has closed; call `preventDefault` to place it yourself. */
  onCloseAutoFocus?: (event: Event) => void;
}

export function AgentPublishDialog({
  open,
  agentName,
  readiness,
  publishing = false,
  onPublish,
  onCancel,
  identity = null,
  onCloseAutoFocus,
}: AgentPublishDialogProps) {
  const { t } = useTranslation("common");
  const publishRef = useRef<HTMLButtonElement>(null);
  const state = usePublishIdentityState(identity, open);

  const missing = readiness.filter((item) => !item.met);
  const ready = missing.length === 0;

  return (
    <Modal open={open} onOpenChange={(next) => !next && onCancel()}>
      {/* While Publish is disabled the initial focus falls back to the panel. */}
      <ModalContent size="sm" busy={publishing} initialFocus={publishRef} onCloseAutoFocus={onCloseAutoFocus}>
        <ModalHeader icon={Lucide.UploadCloud}>
          <ModalTitle>{t("agent.publishAgent", "Publish agent")}</ModalTitle>
          <ModalDescription>
            {identity
              ? t("publishIdentity.descAgent", "Adds a new agent to the library. Nothing already published changes.")
              : t(
                  "agent.publishAgentDesc",
                  "Publishes a new immutable agent snapshot from this draft. The draft stays editable for future changes.",
                )}
          </ModalDescription>
        </ModalHeader>

        <ModalBody>
          {/* Readiness chips: block Publish until the draft is ready (parent D8). */}
          {!ready ? (
            <Callout tone="warning" className="mb-3" title={t("agent.finishBeforePublishing", "Finish before publishing")}>
              {/* mt-1 on top of the Callout's own 2px keeps the chips 6px under the title, as before. */}
              <div className="mt-1 flex flex-wrap gap-1.5">
                {readiness.map((item) => (
                  <span
                    key={item.id}
                    className={`inline-flex items-center gap-1 rounded-md shadow-elevation-0 border border-solid px-[8px] py-[4px] text-[11px] font-medium leading-none ${
                      item.met
                        ? "border-[var(--accent-green-tint)] bg-[var(--accent-green-tint)]/40 text-[var(--accent-dark-green)]"
                        : "border-[var(--accent-yellow-tint)] bg-[var(--bg-primary)] text-[var(--accent-dark-yellow)]"
                    }`}
                  >
                    {item.met ? (
                      <Lucide.Check className="size-3 shrink-0" strokeWidth={2.5} aria-hidden />
                    ) : (
                      <span className="size-1.5 shrink-0 rounded-full bg-current opacity-80" aria-hidden />
                    )}
                    {item.label}
                  </span>
                ))}
              </div>
            </Callout>
          ) : null}

          {identity?.clash ? (
            <div className="mb-3.5">
              <PublishIdentityBody identity={identity} kind="agent" state={state} />
            </div>
          ) : null}

          {/* Provenance chip: the source draft. A republish names its baseline in the change summary instead. */}
          {identity?.clash?.kind === "republish" ? null : (
            <div className="flex items-center gap-1.5 rounded-[8px] bg-[var(--bg-tertiary)] px-2.5 py-2 text-small text-[var(--text-secondary)]">
              <Lucide.GitBranch className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
              {t("agent.fromDraft", "From draft")}
              <strong className="font-semibold text-[var(--text-primary)]">{agentName}</strong>
              {identity?.versionLabel ? <span className="text-[var(--text-muted)]">· {identity.versionLabel}</span> : null}
            </div>
          )}
        </ModalBody>

        <ModalFooter>
          <Button variant="secondary" onClick={onCancel} disabled={publishing}>
            {t("common.cancel", "Cancel")}
          </Button>
          <Tooltip label={ready ? undefined : t("agent.finishRequirementsToPublish", "Finish the requirements above to publish")}>
            <Button
              ref={publishRef}
              onClick={() => onPublish(state.renamed ? { name: state.renamed } : {})}
              disabled={!ready || state.blankName}
              isLoading={publishing}
            >
              {publishing ? t("agent.publishing", "Publishing…") : (state.buttonLabel ?? t("agent.publish", "Publish"))}
            </Button>
          </Tooltip>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
