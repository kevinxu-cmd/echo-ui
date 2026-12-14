import { useCallback, useId, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, RotateCcw } from "lucide-react";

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
import { ScrollFade } from "~/components/scroll-fade";
import {
  EmailApprovalBody,
  EmailReviewEditor,
  EmailReviewWarning,
  useRunFileResolver,
} from "~/components/workflow/email-review";
import { runFilePreviewEntry } from "~/components/workflow/run/run-file-lookup";
import { FilePreviewOverlay, type FileEntry } from "~/components/workflow/run/run-file-preview-panel";
import { DataBlock } from "~/components/workflow/step-io";
import {
  NOTHING_TYPED,
  parseReviewPayload,
  reviewEmail,
  type EmailEdits,
  type EmailReview,
} from "~/lib/review-payload";
import type { RunStepDetail } from "~/lib/workflows.mappers";
import { stepDisplayName } from "~/lib/workflow-view";
import { cn } from "~/utils/cn";

/**
 * One waiting step's decision in progress. The card and the review dialog both read and write it,
 * so they agree, and the dialog's edits outlive closing it.
 */
export type ApprovalDraft = EmailEdits & { comment: string };

const NEW_DRAFT: ApprovalDraft = { email: null, typed: NOTHING_TYPED, overridden: false, comment: "" };

/** Drafts by step id: a new waiting step starts fresh, and switching run tabs keeps each one's. */
export function useApprovalDraft(stepId: string | null) {
  const [drafts, setDrafts] = useState<Record<string, ApprovalDraft>>({});
  const update = useCallback(
    (patch: Partial<ApprovalDraft>) => {
      if (stepId == null) return;
      setDrafts((prev) => ({ ...prev, [stepId]: { ...(prev[stepId] ?? NEW_DRAFT), ...patch } }));
    },
    [stepId],
  );
  return [(stepId != null ? drafts[stepId] : undefined) ?? NEW_DRAFT, update] as const;
}

/** Succeeded upstream steps a reviewer may re-run (trigger excluded — use Restart). */
export function rerunCandidatesFor(
  steps: RunStepDetail[],
  waitingNodeId: string,
  nodeLabels: Record<string, string> = {},
): { nodeId: string; label: string }[] {
  const byNodeId = new Map<string, RunStepDetail>();
  for (const s of steps) {
    if (s.status !== "succeeded" || s.nodeId === waitingNodeId || s.nodeType === "trigger") continue;
    byNodeId.set(s.nodeId, s);
  }
  return Array.from(byNodeId.values()).map((s) => ({
    nodeId: s.nodeId,
    label: stepDisplayName(s, nodeLabels[s.nodeId]),
  }));
}

/** Pretty-printed JSON when the input is a JSON object, the raw text otherwise. */
export function readableText(value: string): string {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed !== null && typeof parsed === "object" ? JSON.stringify(parsed, null, 2) : value;
  } catch {
    return value;
  }
}

type ReviewModalProps = {
  step: RunStepDetail;
  steps: readonly RunStepDetail[];
  submitting: boolean;
  draft: ApprovalDraft;
  onDraftChange: (patch: Partial<ApprovalDraft>) => void;
  onDecide: (decision: "approved" | "rejected", editedInput?: string) => void;
  onClose: () => void;
};

export function CheckpointReviewModal(props: ReviewModalProps) {
  const [payload] = useState(() => parseReviewPayload(props.step.inputData));
  return payload ? <EmailReviewModal {...props} original={payload} /> : <TextReviewModal {...props} />;
}

/** Why Approve is off, beside it and as its description; renders nothing when there is no reason to give. */
function ApproveHint({ id, className, children }: { id: string; className?: string; children: string | null }) {
  return children ? (
    <p id={id} className={cn("min-w-0 text-small text-[var(--text-secondary)]", className)}>
      {children}
    </p>
  ) : null;
}

function ReviewDialog({
  title,
  hint,
  approveHint = null,
  focusDialog = false,
  className,
  edited,
  dirty = edited,
  approvable,
  submitting,
  onReset,
  onDecide,
  onClose,
  children,
}: {
  title: string;
  hint: string;
  approveHint?: string | null;
  /** Open with focus on the dialog itself instead of its first control. */
  focusDialog?: boolean;
  className: string;
  /** Whether what Approve sends differs from the original; names the button. */
  edited: boolean;
  /** Whether anything differs, even text that does not change what is sent yet; offers Use original. */
  dirty?: boolean;
  approvable: boolean;
  submitting: boolean;
  onReset: () => void;
  onDecide: (decision: "approved" | "rejected") => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation("common");
  const approveHintId = useId();
  return (
    <Modal open onOpenChange={(open) => (open ? undefined : onClose())}>
      <ModalContent
        size="lg"
        className={className}
        onOpenAutoFocus={(event) => {
          if (!focusDialog) return;
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <ModalHeader>
          <ModalTitle>{title}</ModalTitle>
          <ModalDescription>{hint}</ModalDescription>
        </ModalHeader>
        {children}
        <ModalFooter>
          {dirty ? (
            <Button variant="link" className="mr-auto" disabled={submitting} onClick={onReset}>
              {t("workflow.approval.discardEdit", "Use original")}
            </Button>
          ) : null}
          <ApproveHint id={approveHintId}>{approveHint}</ApproveHint>
          <Button
            variant="outline"
            disabled={submitting}
            onClick={() => onDecide("rejected")}
            className="text-[var(--accent-red)]"
          >
            {t("workflow.approval.reject", "Reject")}
          </Button>
          <Button
            disabled={submitting || !approvable}
            aria-describedby={approveHint ? approveHintId : undefined}
            onClick={() => onDecide("approved")}
          >
            {submitting
              ? t("workflow.approval.submitting", "Submitting…")
              : edited
                ? t("workflow.approval.approveEdited", "Approve with edits")
                : t("workflow.approval.approve", "Approve")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function TextReviewModal({ step, submitting, onDecide, onClose }: ReviewModalProps) {
  const { t } = useTranslation("common");
  const [original] = useState(() => readableText(step.inputData ?? ""));
  const [draft, setDraft] = useState(original);
  const edited = draft !== original;
  return (
    <ReviewDialog
      title={t("workflow.approval.reviewTitle", "Review before continuing")}
      hint={t(
        "workflow.approval.reviewHint",
        "{{name}} is waiting for you. Edit the text below if needed; approving sends it to the next step.",
        { name: stepDisplayName(step) },
      )}
      className="max-w-[960px]"
      edited={edited}
      approvable
      submitting={submitting}
      onReset={() => setDraft(original)}
      onDecide={(decision) => onDecide(decision, decision === "approved" && edited ? draft : undefined)}
      onClose={onClose}
    >
      <ModalBody>
        <textarea
          aria-label={t("workflow.approval.editInputTitle", "Edit what the next step receives")}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="h-[55vh] w-full resize-none rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-4 py-3 text-[14px] leading-[1.6] text-[var(--text-primary)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        />
      </ModalBody>
    </ReviewDialog>
  );
}

function EmailReviewModal({
  original,
  step,
  steps,
  submitting,
  draft,
  onDraftChange,
  onDecide,
  onClose,
}: ReviewModalProps & { original: EmailReview }) {
  const { t } = useTranslation("common");
  // Remounting the editor is what clears text, and the error, left in its add inputs.
  const [editorKey, setEditorKey] = useState(0);
  const [preview, setPreview] = useState<FileEntry | null>(null);
  const resolveFile = useRunFileResolver(steps, original.attachments);
  const review = reviewEmail(original, draft, step.inputData ?? "");

  function reset() {
    onDraftChange({ email: null, typed: NOTHING_TYPED, overridden: false });
    setEditorKey((key) => key + 1);
  }

  return (
    <ReviewDialog
      title={t("workflow.approval.email.reviewTitle", "Review the email before it is sent")}
      hint={t("workflow.approval.email.reviewHint", "Edit anything that is wrong. Approving sends exactly this.")}
      className="flex max-h-[calc(100dvh-32px)] flex-col"
      approveHint={
        review.unfinished
          ? t("workflow.approval.email.fixRecipientToApprove", "Fix or clear the unfinished recipient to approve.")
          : review.email.to.length === 0
            ? t("workflow.approval.email.addRecipientToApprove", "Add a recipient in To to approve.")
            : review.invalidRecipient
              ? t("workflow.approval.email.replaceFlaggedToApprove", "Replace or remove each flagged recipient to approve.")
              : null
      }
      // Its first control is a recipient's remove button, whose tooltip would cover the hint and which a stray
      // Enter would press.
      focusDialog
      edited={review.edited}
      dirty={review.edited || review.unfinished}
      approvable={review.approvable}
      submitting={submitting}
      onReset={reset}
      onDecide={(decision) =>
        decision === "rejected" ? onDecide("rejected") : onDecide("approved", review.editedInput)
      }
      onClose={onClose}
    >
      {/* shrink-0: the sheet clips its overflow, so in a short window it would shrink instead of this column scrolling. */}
      <ScrollFade className="flex min-h-0 flex-col gap-2 overflow-y-auto px-5 py-2 *:shrink-0">
        <EmailReviewEditor
          key={editorKey}
          value={draft.email ?? original}
          onChange={(email) => onDraftChange({ email })}
          resolveFile={resolveFile}
          onPreview={(file) => setPreview(runFilePreviewEntry(file))}
          defaultTyped={draft.typed}
          onTypedChange={(typed) => onDraftChange({ typed })}
        />
        <EmailReviewWarning
          payload={original}
          overridden={draft.overridden}
          onOverriddenChange={(overridden) => onDraftChange({ overridden })}
        />
      </ScrollFade>
      {preview ? <FilePreviewOverlay file={preview} inDialog onClose={() => setPreview(null)} /> : null}
    </ReviewDialog>
  );
}

/** Checkpoint decision (approve / reject / re-run) shown while a run waits; the host supplies the section around it. */
export function CheckpointApprovalCard({
  runId,
  step,
  steps,
  submitting,
  rerunCandidates,
  draft,
  onDraftChange,
  onDecide,
  onRerun,
  onOpenReview,
}: {
  runId: string;
  step: RunStepDetail;
  steps: readonly RunStepDetail[];
  submitting: boolean;
  rerunCandidates: { nodeId: string; label: string }[];
  draft: ApprovalDraft;
  onDraftChange: (patch: Partial<ApprovalDraft>) => void;
  onDecide: (
    runId: string,
    stepId: string,
    decision: "approved" | "rejected",
    comment: string,
    editedInput?: string,
  ) => void;
  onRerun: (runId: string, stepId: string, nodeIds: string[]) => void;
  onOpenReview: () => void;
}) {
  const { t } = useTranslation("common");
  const [rerunOpen, setRerunOpen] = useState(false);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const original = useMemo(() => parseReviewPayload(step.inputData), [step.inputData]);
  // What Approve sends, so the card shows the dialog's kept edits and never approves around them.
  const review = useMemo(
    () => (original ? reviewEmail(original, draft, step.inputData ?? "") : null),
    [original, draft, step.inputData],
  );
  const comment = draft.comment;
  const approveHintId = useId();
  // The card cannot edit recipients, so it points to the dialog that can.
  const approveHint =
    review == null
      ? null
      : review.unfinished
        ? t("workflow.approval.email.finishRecipientInReview", "Use Review & edit to finish adding a recipient.")
        : review.email.to.length === 0
          ? t("workflow.approval.email.addRecipientInReview", "Use Review & edit to add a recipient.")
          : review.invalidRecipient
            ? t(
                "workflow.approval.email.replaceFlaggedInReview",
                "Use Review & edit to replace or remove each flagged recipient.",
              )
            : null;
  const toggleNode = (nodeId: string) =>
    setSelectedNodeIds((prev) =>
      prev.includes(nodeId) ? prev.filter((id) => id !== nodeId) : [...prev, nodeId],
    );
  return (
    <div className="flex flex-col">
      {step.inputData != null ? (
        <>
          {review ? (
            <EmailApprovalBody
              payload={review.email}
              steps={steps}
              overridden={draft.overridden}
              onOverriddenChange={(overridden) => onDraftChange({ overridden })}
            />
          ) : (
            <DataBlock label={t("workflow.approval.inputUnderReview", "Input under review")} value={step.inputData} />
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={submitting}
            onClick={onOpenReview}
            className="mt-1.5 h-7 gap-1 self-start rounded-[8px] px-2.5 text-[12px]"
          >
            <Pencil className="size-3.5" strokeWidth={2} aria-hidden />
            {t("workflow.approval.reviewAndEdit", "Review & edit")}
          </Button>
        </>
      ) : null}
      <label className="sr-only" htmlFor={`approval-comment-${step.id}`}>
        {t("workflow.approval.decisionComment", "Decision comment")}
      </label>
      <textarea
        id={`approval-comment-${step.id}`}
        value={comment}
        onChange={(e) => onDraftChange({ comment: e.target.value })}
        placeholder={t("workflow.approval.commentPlaceholder", "Add a comment (optional)")}
        rows={2}
        className="mt-2 w-full resize-none rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2.5 py-1.5 text-small leading-[1.5] text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      />
      {rerunCandidates.length > 0 ? (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setRerunOpen((v) => !v)}
            className="text-small font-medium underline decoration-dotted underline-offset-2"
            style={{ color: "var(--accent-dark-yellow)" }}
          >
            {rerunOpen
              ? t("workflow.approval.hideRerunOptions", "Hide re-run options")
              : t("workflow.approval.rerunEarlierStep", "Re-run an earlier step first")}
          </button>
          {rerunOpen ? (
            <div className="mt-1.5 rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-2">
              <p className="mb-1.5 text-[11px] text-[var(--text-secondary)]">
                {t("workflow.approval.rerunHint", "Pick step(s) to re-run - everything after them re-runs too, then pauses here again.")}
              </p>
              <div className="flex flex-col gap-1">
                {rerunCandidates.map((c) => (
                  <label key={c.nodeId} className="flex items-center gap-2 text-small text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={selectedNodeIds.includes(c.nodeId)}
                      onChange={() => toggleNode(c.nodeId)}
                    />
                    <span className="truncate">{c.label}</span>
                  </label>
                ))}
              </div>
              <div className="mt-2 flex justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={submitting || selectedNodeIds.length === 0}
                  onClick={() => onRerun(runId, step.id, selectedNodeIds)}
                  className="h-7 gap-1 rounded-[8px] px-2.5"
                >
                  <RotateCcw className="size-3.5" strokeWidth={2} aria-hidden />
                  {t("workflow.approval.rerunSelected", "Re-run selected")}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      {/* Its own line: beside the buttons it would squeeze "Approve with edits" in a narrow panel. */}
      <ApproveHint id={approveHintId} className="mt-2">
        {approveHint}
      </ApproveHint>
      <div className="mt-2 flex items-center justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={submitting}
          onClick={() => onDecide(runId, step.id, "rejected", comment)}
          className="h-7 shrink-0 rounded-[8px] px-2.5 text-[var(--accent-red)]"
        >
          {t("workflow.approval.reject", "Reject")}
        </Button>
        <Button
          variant="primary"
          size="sm"
          disabled={submitting || (review != null && !review.approvable)}
          aria-describedby={approveHint ? approveHintId : undefined}
          onClick={() => onDecide(runId, step.id, "approved", comment, review?.editedInput)}
          className="h-7 shrink-0 rounded-[8px] px-2.5"
        >
          {submitting
            ? t("workflow.approval.submitting", "Submitting…")
            : review?.edited
              ? t("workflow.approval.approveEdited", "Approve with edits")
              : t("workflow.approval.approve", "Approve")}
        </Button>
      </div>
    </div>
  );
}
