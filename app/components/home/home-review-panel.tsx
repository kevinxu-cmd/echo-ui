/**
 * Home's review panel: an Action required row opened in place, so an operator
 * approves, uploads or retries with the run in front of them instead of from a
 * one-line row. Same `DetailPanel` the run view uses, same approval anatomy
 * (input under review, comment, re-run an earlier step), plus the workflow's
 * map and its step timeline so the decision reads as a point in a workflow.
 *
 * The panel owns the decision; the route owns the queue. On success it calls
 * `onResolved`, and the route moves the panel to the next row.
 */
import { CircleAlert, Download, ExternalLink, PenLine, RotateCcw, Upload, UserCheck, Workflow } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import {
  attentionActions,
  attentionChip,
  attentionPhrase,
  canActOnRun,
  type AttentionAction,
  type AttentionRow,
} from "~/components/home/home-core";
import { decisionLanded, sendDecision } from "~/components/home/home-decisions";
import type { PreviewNode, RunPreview } from "~/components/home/run-preview-core";
import { ScrollFade } from "~/components/scroll-fade";
import { Button } from "~/components/ui/atoms/button";
import { DetailPanel, PanelSection } from "~/components/ui/organisms/detail-panel";
import { toast } from "~/components/ui/organisms/toaster";
import { readableText } from "~/components/workflow/checkpoint-approval-card";
import { EmailReviewEditor, EmailReviewSheet, EmailReviewWarning } from "~/components/workflow/email-review";
import { runFilePreviewEntry } from "~/components/workflow/run/run-file-lookup";
import { FilePreviewOverlay, type FileEntry } from "~/components/workflow/run/run-file-preview-panel";
import { FileStepActionCard } from "~/components/workflow/run/run-overview-panel";
import { postRunAction } from "~/components/workflow/run/run-toast-driver";
import { useWorkflowConnectors } from "~/components/workflow/run/use-workflow-connectors";
import { YourTurnSection } from "~/components/workflow/run/your-turn-section";
import { WorkflowRunGraph, waitingToken } from "~/components/workflow/workflow-run-graph";
import { triggerLabel } from "~/components/workflow/workflow-card-logic";
import { formatRunTimestamp } from "~/components/workflow/workflow-overview-logic";
import { useTimeZone } from "~/hooks/use-time-zone";
import { NOTHING_TYPED, parseReviewPayload, reviewEmail, type EmailEdits } from "~/lib/review-payload";
import { setStepUploadFields, type WorkflowStepUpload } from "~/lib/workflow-file-run-input";
import { formatDurationMs, runNumberLabel } from "~/lib/workflow-view";
import { cn } from "~/utils/cn";

const TEXTAREA_CLASS =
  "w-full resize-y rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-[13px] leading-[1.6] text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]";

const NO_EMAIL_EDITS: EmailEdits = { email: null, typed: NOTHING_TYPED, overridden: false };

export type HomeReviewPanelProps = {
  /** Null keeps the panel mounted but closed, so it can slide. */
  row: AttentionRow | null;
  preview: RunPreview | null;
  /** The server would not preview this run; the panel points at the run page instead. */
  previewUnavailable: boolean;
  /** Focus the decision buttons on arrival - set when a decision brought the panel here. */
  focusActions: boolean;
  /** Review and decide an email approval here instead of linking to the run page. */
  emailInPlace?: boolean;
  now: number;
  viewerId: string | null;
  position: { index: number; total: number };
  nextTitle: string | null;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onResolved: (rowId: string) => void;
};

export function HomeReviewPanel(props: HomeReviewPanelProps) {
  const { row, preview, position, onPrev, onNext, onClose } = props;
  const { t } = useTranslation("common");
  const open = row != null;
  const meta = row
    ? [preview ? runNumberLabel(preview.runNumber) : null, waitingFor(props.now, row, t)]
        .filter(Boolean)
        .join(" · ")
    : undefined;
  return (
    <DetailPanel
      open={open}
      onClose={onClose}
      widthClass="w-[min(420px,calc(100%-24px))]"
      ariaLabel={t("home.review.panelLabel", "Review")}
      // The body scrolls itself, so the decision footer sits under the scroll
      // area and its fade, not inside them.
      scroll={false}
      raised
      header={{
        kind: <Workflow className="size-4" strokeWidth={1.8} aria-hidden />,
        title: row?.title,
        meta,
        nav: { onPrev, onNext, hasPrev: position.total > 1, hasNext: position.total > 1 },
        openHref: row?.href,
        actions:
          position.total > 1 ? (
            <span className="px-1 text-[11px] tabular-nums text-[var(--text-muted)]">
              {t("home.review.position", "{{index}} of {{total}}", position)}
            </span>
          ) : undefined,
      }}
    >
      {/* Keyed so a different row starts with a clean draft and comment. */}
      {row ? <ReviewBody key={row.id} {...props} row={row} /> : null}
    </DetailPanel>
  );
}

function waitingFor(now: number, row: AttentionRow, t: ReturnType<typeof useTranslation>["t"]): string | null {
  if (row.at == null) return null;
  const minutes = Math.max(0, Math.floor((now - row.at) / 60_000));
  const span =
    minutes < 60
      ? t("home.review.minutes", "{{count}} min", { count: Math.max(1, minutes) })
      : t("home.review.hours", "{{count}} h", { count: Math.floor(minutes / 60) });
  return row.kind === "failed"
    ? t("home.review.failedAgo", "failed {{span}} ago", { span })
    : t("home.review.waiting", "waiting {{span}}", { span });
}

function ReviewBody({
  row,
  preview,
  previewUnavailable,
  focusActions,
  emailInPlace = false,
  viewerId,
  nextTitle,
  onResolved,
}: HomeReviewPanelProps & { row: AttentionRow }) {
  const { t } = useTranslation("common");
  const timeZone = useTimeZone();
  const chip = attentionChip(row);
  const step = preview?.focusStep ?? null;
  const original = step?.inputData != null ? readableText(step.inputData) : null;
  // Null until the reviewer types: the preview can land after the panel
  // opens, and a draft seeded empty would then read as an edit wiping it.
  const [typed, setTyped] = useState<string | null>(null);
  const draft = typed ?? original ?? "";
  const [comment, setComment] = useState("");
  const [rerunOpen, setRerunOpen] = useState(false);
  const [rerunIds, setRerunIds] = useState<string[]>([]);
  const [busy, setBusy] = useState<AttentionAction["kind"] | "rerun" | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const emailOriginal = useMemo(
    // Parsed either way: without `emailInPlace` the panel still shows the email, read-only, beside its Review link.
    () => (step?.nodeType === "checkpoint" ? parseReviewPayload(step.inputData) : null),
    [step],
  );
  const [emailEdits, setEmailEdits] = useState(NO_EMAIL_EDITS);
  // Remounting the editor is what clears text left in its add inputs.
  const [editorKey, setEditorKey] = useState(0);
  const [filePreview, setFilePreview] = useState<FileEntry | null>(null);
  // What Approve sends: the same rules as the run page's review.
  const email = useMemo(
    () => (emailOriginal ? reviewEmail(emailOriginal, emailEdits, step?.inputData ?? "") : null),
    [emailOriginal, emailEdits, step],
  );
  const reviewFiles = preview?.reviewFiles;
  const resolveFile = useCallback(
    (fileId: string) => reviewFiles?.find((file) => file.fileId === fileId) ?? null,
    [reviewFiles],
  );
  const edited = email ? email.edited : original != null && typed != null && typed !== original;
  const approveHint =
    email == null || email.approvable
      ? null
      : email.unfinished
        ? t("workflow.approval.email.fixRecipientToApprove", "Fix or clear the unfinished recipient to approve.")
        : email.email.to.length === 0
          ? t("workflow.approval.email.addRecipientToApprove", "Add a recipient in To to approve.")
          : email.invalidRecipient
            ? t("workflow.approval.email.replaceFlaggedToApprove", "Replace or remove each flagged recipient to approve.")
            : null;
  const approveHintId = useId();
  const footerRef = useRef<HTMLDivElement>(null);

  // Keyboard users keep their place through the queue: after a decision the
  // next item's actions take focus, instead of focus falling to <body>.
  useEffect(() => {
    if (focusActions) footerRef.current?.querySelector<HTMLElement>("button, a")?.focus();
  }, [focusActions]);
  // A waiting file step is decided in the section, with the run page's choices (this computer, the
  // Data Room, connected storage), so the footer offers nothing of its own for it.
  const fileStep =
    step != null && (step.nodeType === "file_upload" || step.nodeType === "file_download") && row.createdBy === viewerId
      ? step
      : null;
  const connectors = useWorkflowConnectors();
  const actions =
    fileStep != null
      ? []
      : attentionActions(row, viewerId, t("workflow.waitingForSaveChoice", "Choose where to save"), emailInPlace);
  const canDecide = fileStep != null || actions.some((action) => action.kind !== "link");
  const stepId = row.waitingStep?.id ?? step?.id ?? "";

  const nodeLabels = useMemo(
    () => Object.fromEntries((preview?.graph?.nodes ?? []).map((node) => [node.id, node.label])),
    [preview],
  );
  const finish = useCallback(
    (resultRunId: string | null, kind: "approve" | "rerun") => {
      onResolved(row.id);
      decisionLanded(row, kind, resultRunId, nodeLabels);
    },
    [nodeLabels, onResolved, row],
  );

  const act = useCallback(
    async (kind: Exclude<AttentionAction["kind"], "link">) => {
      if (busy != null || row.runId == null) return;
      // Busy from the start, so a second click cannot open another file picker.
      setBusy(kind);
      const outcome = await sendDecision(row, kind, {
        stepId,
        comment,
        editedInput: email ? email.editedInput : edited ? draft : undefined,
        nodeLabels,
      });
      setBusy(null);
      if (outcome === "sent") onResolved(row.id);
    },
    [busy, comment, draft, edited, email, nodeLabels, onResolved, row, stepId],
  );

  const rerun = useCallback(async () => {
    if (busy != null || row.runId == null || rerunIds.length === 0) return;
    setBusy("rerun");
    const result = await postRunAction({
      intent: "rerunCheckpoint",
      runId: row.runId,
      stepId,
      nodeIds: rerunIds.join(","),
    });
    setBusy(null);
    if (result.error != null) {
      toast.error(result.error);
      return;
    }
    finish(result.runId, "rerun");
  }, [busy, finish, rerunIds, row.runId, stepId]);

  // Inputs, a file from this computer, the Data Room or connected storage, or where to save one: the
  // same fields the run page sends.
  const submitStep = useCallback(
    async (waitingStepId: string, upload: WorkflowStepUpload) => {
      if (busy != null || row.runId == null) return;
      setBusy("approve");
      const fields = new FormData();
      setStepUploadFields(fields, upload);
      const result = await postRunAction({
        intent: "stepDecision",
        runId: row.runId,
        stepId: waitingStepId,
        decision: "approved",
        ...(Object.fromEntries(fields) as Record<string, string>),
      });
      setBusy(null);
      if (result.error != null) {
        toast.error(result.error);
        return;
      }
      finish(result.runId, "approve");
    },
    [busy, finish, row.runId],
  );

  const graph = preview?.graph ?? null;
  const doneCount = graph?.nodes.filter((node) => node.status === "done").length ?? 0;
  const focusPill =
    chip === "failed"
      ? t("home.review.failedHere", "Failed here")
      : chip === "upload"
        ? t("home.review.needsFile", "Needs a file")
        : chip === "inputs"
          ? t("home.review.needsInput", "Needs your input")
          : t("home.review.waitingOnYou", "Waiting on you");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScrollFade className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <PanelSection
          label={t("home.review.workflow", "Workflow")}
          trailing={
            graph ? (
              <span className="text-small text-[var(--text-muted)]">
                {t("home.review.progress", "{{done}} of {{total}} steps done", {
                  done: doneCount,
                  total: graph.nodes.length,
                })}
              </span>
            ) : null
          }
          className="bg-[var(--bg-secondary)]"
        >
          {graph ? (
            <WorkflowRunGraph
              graph={graph}
              size="panel"
              focusLabel={focusPill}
              highlightNodeId={hovered}
              className="mx-auto py-1"
            />
          ) : (
            <Placeholder lines={1} tall />
          )}
        </PanelSection>

        {previewUnavailable && preview == null ? (
          <PanelSection label={t("home.review.unavailableLabel", "Run")}>
            <p className="text-small text-[var(--text-secondary)]">
              {t(
                "home.review.unavailable",
                "This run could not be loaded here. Open it to see where it stopped and decide there.",
              )}
            </p>
            <Button asChild variant="outline" size="sm" className="self-start">
              <Link to={row.href}>{t("common.viewRun", "View run")}</Link>
            </Button>
          </PanelSection>
        ) : chip === "approval" ? (
          <YourTurnSection
            tone="yellow"
            icon={<UserCheck className="size-4" strokeWidth={2} aria-hidden />}
            title={preview?.focusLabel ?? attentionPhrase(row, null)}
            kind={t("home.review.approval", "Approval")}
          >
              {preview == null ? (
                <Placeholder lines={4} />
              ) : email && emailOriginal ? (
                <div className="flex flex-col gap-2">
                  {canDecide ? (
                    <EmailReviewEditor
                      key={editorKey}
                      value={emailEdits.email ?? emailOriginal}
                      onChange={(next) => setEmailEdits((edits) => ({ ...edits, email: next }))}
                      resolveFile={resolveFile}
                      onPreview={(file) => setFilePreview(runFilePreviewEntry(file))}
                      onTypedChange={(next) => setEmailEdits((edits) => ({ ...edits, typed: next }))}
                    />
                  ) : (
                    <EmailReviewSheet
                      payload={emailOriginal}
                      resolveFile={resolveFile}
                      onPreview={(file) => setFilePreview(runFilePreviewEntry(file))}
                    />
                  )}
                  <EmailReviewWarning
                    payload={emailOriginal}
                    overridden={emailEdits.overridden}
                    onOverriddenChange={
                      canDecide ? (overridden) => setEmailEdits((edits) => ({ ...edits, overridden })) : undefined
                    }
                  />
                  {email.edited || email.unfinished ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEmailEdits(NO_EMAIL_EDITS);
                        setEditorKey((key) => key + 1);
                      }}
                      className="self-end text-small font-medium text-[var(--accent-blue)] hover:underline"
                    >
                      {t("workflow.approval.discardEdit", "Use original")}
                    </button>
                  ) : null}
                  {/* The Radix path traps focus in the preview and hands it back to the chip on close. */}
                  {filePreview ? (
                    <FilePreviewOverlay file={filePreview} inDialog onClose={() => setFilePreview(null)} />
                  ) : null}
                </div>
              ) : original != null ? (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor={`review-input-${row.id}`} className="text-small text-[var(--text-secondary)]">
                      {t("workflow.approval.inputUnderReview", "Input under review")}
                    </label>
                    {edited ? (
                      <button
                        type="button"
                        onClick={() => setTyped(null)}
                        className="text-small font-medium text-[var(--accent-blue)] hover:underline"
                      >
                        {t("workflow.approval.discardEdit", "Use original")}
                      </button>
                    ) : null}
                  </div>
                  <textarea
                    id={`review-input-${row.id}`}
                    value={draft}
                    onChange={(event) => setTyped(event.target.value)}
                    disabled={!canDecide}
                    rows={10}
                    className={TEXTAREA_CLASS}
                  />
                </div>
              ) : !preview.payloadsVisible ? (
                <p className="text-small text-[var(--text-secondary)]">
                  {t(
                    "home.review.payloadHidden",
                    "Only the person who started this run, or an editor of the workflow, can see what it is waiting to send.",
                  )}
                </p>
              ) : null}
              {canDecide ? (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={`review-comment-${row.id}`} className="text-small text-[var(--text-secondary)]">
                      {t("workflow.approval.decisionComment", "Decision comment")}
                    </label>
                    <textarea
                      id={`review-comment-${row.id}`}
                      value={comment}
                      onChange={(event) => setComment(event.target.value)}
                      placeholder={t("workflow.approval.commentPlaceholder", "Add a comment (optional)")}
                      rows={2}
                      className={cn(TEXTAREA_CLASS, "resize-none")}
                    />
                  </div>
                  {preview && preview.rerunCandidates.length > 0 ? (
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRerunOpen((open) => !open)}
                        aria-expanded={rerunOpen}
                        className="self-start text-small font-medium underline decoration-dotted underline-offset-2"
                        style={{ color: "var(--accent-dark-yellow)" }}
                      >
                        {rerunOpen
                          ? t("workflow.approval.hideRerunOptions", "Hide re-run options")
                          : t("workflow.approval.rerunEarlierStep", "Re-run an earlier step first")}
                      </button>
                      {rerunOpen ? (
                        <div className="flex flex-col gap-1.5 rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-2">
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {t(
                              "workflow.approval.rerunHint",
                              "Pick step(s) to re-run - everything after them re-runs too, then pauses here again.",
                            )}
                          </p>
                          {preview.rerunCandidates.map((candidate) => (
                            <label key={candidate.nodeId} className="flex items-center gap-2 text-small text-[var(--text-primary)]">
                              <input
                                type="checkbox"
                                checked={rerunIds.includes(candidate.nodeId)}
                                onChange={() =>
                                  setRerunIds((ids) =>
                                    ids.includes(candidate.nodeId)
                                      ? ids.filter((id) => id !== candidate.nodeId)
                                      : [...ids, candidate.nodeId],
                                  )
                                }
                              />
                              <span className="truncate">{candidate.label}</span>
                            </label>
                          ))}
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy != null || rerunIds.length === 0}
                            isLoading={busy === "rerun"}
                            onClick={rerun}
                            className="h-7 gap-1 self-end rounded-[8px] px-2.5 text-small"
                          >
                            <RotateCcw className="size-3.5" strokeWidth={2} aria-hidden />
                            {t("workflow.approval.rerunSelected", "Re-run selected")}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </>
              ) : canActOnRun(row, viewerId) ? null : (
                // The starter of an email approval decides it on the run page: the footer's Review link, not this note.
                <NotYours />
              )}
          </YourTurnSection>
        ) : chip === "inputs" ? (
          <YourTurnSection
            tone="yellow"
            icon={<PenLine className="size-4" strokeWidth={2} aria-hidden />}
            title={preview?.focusLabel ?? attentionPhrase(row, null)}
            kind={t("home.review.inputs", "Inputs")}
          >
            {preview == null ? (
              <Placeholder lines={3} />
            ) : step?.nodeType === "agent" && row.createdBy === viewerId ? (
              <FileStepActionCard step={step} submitting={busy != null} onUpload={submitStep} />
            ) : (
              <NotYours />
            )}
          </YourTurnSection>
        ) : chip === "upload" || chip === "download" ? (
          <YourTurnSection
            tone="blue"
            icon={
              chip === "upload" ? (
                <Upload className="size-4" strokeWidth={2} aria-hidden />
              ) : (
                <Download className="size-4" strokeWidth={2} aria-hidden />
              )
            }
            title={preview?.focusLabel ?? attentionPhrase(row, null)}
            kind={chip === "upload" ? t("home.review.fileNeeded", "File needed") : t("home.review.fileReady", "File ready")}
          >
              {fileStep != null ? (
                <FileStepActionCard
                  step={fileStep}
                  submitting={busy != null}
                  onUpload={submitStep}
                  connectors={connectors}
                />
              ) : (
                <>
                  <p className="text-small text-[var(--text-secondary)]">
                    {chip === "upload"
                      ? t("home.review.uploadHint", "The run is paused until a file is added. It continues from here as soon as you upload one.")
                      : t("home.review.downloadHint", "The run has a file ready. Open the run to choose where to save it.")}
                  </p>
                  {preview == null || canDecide ? null : <NotYours />}
                </>
              )}
          </YourTurnSection>
        ) : chip === "failed" ? (
          <YourTurnSection
            tone="red"
            icon={<CircleAlert className="size-4" strokeWidth={2} aria-hidden />}
            title={preview?.focusLabel ?? attentionPhrase(row, null)}
            kind={t("home.review.status.failed", "Failed")}
          >
              {preview == null ? (
                <Placeholder lines={2} />
              ) : (
                <p className="whitespace-pre-wrap break-words text-small text-[var(--text-primary)]">
                  {preview.error ?? t("home.review.noError", "The run stopped without an error message.")}
                </p>
              )}
              {canDecide ? null : <NotYours />}
          </YourTurnSection>
        ) : null}

        <PanelSection label={t("home.review.steps", "Steps")}>
          {graph ? (
            <StepTimeline nodes={graph.nodes} hovered={hovered} onHover={setHovered} />
          ) : (
            <Placeholder lines={4} />
          )}
        </PanelSection>

        {preview ? (
          <PanelSection label={t("home.review.details", "Details")} className="border-b-0">
            <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-small">
              <dt className="text-[var(--text-muted)]">{t("home.review.startedBy", "Started by")}</dt>
              <dd className="truncate text-[var(--text-primary)]">
                {preview.createdByName ?? triggerLabel(preview.triggerType)}
              </dd>
              <dt className="text-[var(--text-muted)]">{t("home.review.started", "Started")}</dt>
              <dd className="text-[var(--text-primary)]">
                {formatRunTimestamp(Date.now(), preview.startedAt ?? preview.createdAt, timeZone)}
              </dd>
              <dt className="text-[var(--text-muted)]">{t("home.review.run", "Run")}</dt>
              <dd>
                <Link to={row.href} className="inline-flex items-center gap-1 text-[var(--accent-blue)] hover:underline">
                  {runNumberLabel(preview.runNumber)}
                  <ExternalLink className="size-3" strokeWidth={2} aria-hidden />
                </Link>
              </dd>
            </dl>
          </PanelSection>
        ) : null}
      </ScrollFade>

      {/* Outside the scroll area so the decision stays in reach however long
          the input runs. */}
      <div ref={footerRef} className="flex shrink-0 items-center gap-2 border-t border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-2.5">
        {approveHint && canDecide ? (
          // Why Approve is off, beside it and as its description.
          <span id={approveHintId} className="min-w-0 flex-1 text-small text-[var(--text-secondary)]">
            {approveHint}
          </span>
        ) : (
          <span className="min-w-0 flex-1 truncate text-small text-[var(--text-muted)]">
            {nextTitle ? t("home.review.next", "Next: {{title}}", { title: nextTitle }) : t("home.review.last", "Last item")}
          </span>
        )}
        {actions.map((action) =>
          action.kind === "link" ? (
            <Button key={action.label} asChild variant={action.primary ? "primary" : "outline"} size="sm">
              <Link to={action.href} aria-label={action.ariaLabel}>
                {action.label}
              </Link>
            </Button>
          ) : (
            <Button
              key={action.kind}
              variant={action.kind === "deny" ? "outline" : "primary"}
              size="sm"
              isLoading={busy === action.kind}
              disabled={busy != null || (action.kind === "approve" && (preview == null || email?.approvable === false))}
              aria-describedby={action.kind === "approve" && approveHint ? approveHintId : undefined}
              onClick={() => void act(action.kind)}
              className={action.kind === "deny" ? "text-[var(--accent-red)]" : undefined}
            >
              {action.kind === "approve" && edited
                ? t("workflow.approval.approveEdited", "Approve with edits")
                : action.label}
            </Button>
          ),
        )}
      </div>
    </div>
  );
}

function NotYours() {
  const { t } = useTranslation("common");
  return (
    <p className="text-small text-[var(--text-secondary)]">
      {t("home.review.notYours", "Only the person who started this run can act on it. Open the run to follow it.")}
    </p>
  );
}

const STATUS_COPY: Record<PreviewNode["status"], [key: string, fallback: string]> = {
  done: ["home.review.status.done", "Done"],
  waiting: ["home.review.status.waiting", "Waiting"],
  failed: ["home.review.status.failed", "Failed"],
  running: ["home.review.status.running", "Running"],
  pending: ["home.review.status.pending", "Not run yet"],
  skipped: ["home.review.status.skipped", "Skipped"],
};

function StepTimeline({
  nodes,
  hovered,
  onHover,
}: {
  nodes: PreviewNode[];
  hovered: string | null;
  onHover: (id: string | null) => void;
}) {
  const { t } = useTranslation("common");
  return (
    <ol className="-mx-2 flex flex-col">
      {nodes.map((node, i) => {
        const last = i === nodes.length - 1;
        const now = node.status === "waiting" || node.status === "failed";
        const fill =
          node.status === "done"
            ? "var(--accent-green)"
            : node.status === "waiting"
              ? waitingToken(node)
              : node.status === "failed"
                ? "var(--accent-red)"
                : node.status === "running"
                  ? "var(--accent-blue)"
                  : null;
        const travelled = node.status === "done" && nodes[i + 1] && nodes[i + 1].status !== "pending";
        const [key, fallback] = STATUS_COPY[node.status];
        return (
          <li
            key={node.id}
            onPointerEnter={() => onHover(node.id)}
            onPointerLeave={() => onHover(null)}
            className={cn(
              "relative flex h-8 items-center gap-2.5 rounded-[6px] px-2 transition-colors duration-fast ease-out",
              hovered === node.id && "bg-[var(--bg-tertiary)]",
            )}
          >
            {last ? null : (
              <span
                aria-hidden
                className="absolute left-[15px] top-6 h-4 w-0.5 rounded-full"
                style={{ background: travelled ? "color-mix(in srgb, var(--accent-green) 40%, transparent)" : "var(--border-subtle)" }}
              />
            )}
            <span
              aria-hidden
              className={cn(
                "relative grid size-4 shrink-0 place-items-center text-caption font-bold leading-none text-[var(--text-inverse)]",
                node.type === "trigger" ? "rounded-full" : "rounded-[4px]",
                fill == null && "border-[1.5px] border-solid border-[var(--border-strong)] bg-[var(--bg-primary)] opacity-60",
              )}
              style={
                fill
                  ? {
                      background: fill,
                      boxShadow: now ? `0 0 0 3px color-mix(in srgb, ${fill} 22%, transparent)` : undefined,
                    }
                  : undefined
              }
            >
              {node.status === "done" ? "✓" : node.status === "failed" ? "!" : null}
            </span>
            <span
              className={cn(
                "min-w-0 flex-1 truncate text-[13px]",
                now
                  ? "font-semibold text-[var(--text-primary)]"
                  : node.status === "done"
                    ? "text-[var(--text-primary)]"
                    : "text-[var(--text-muted)]",
              )}
            >
              {node.label}
            </span>
            <span className="shrink-0 text-small tabular-nums text-[var(--text-muted)]">
              <span className="sr-only">{t(key, fallback)} </span>
              {now
                ? t(key, fallback)
                : node.durationMs != null
                  ? formatDurationMs(node.durationMs)
                  : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Placeholder({ lines, tall = false }: { lines: number; tall?: boolean }) {
  return (
    <div className="flex flex-col gap-2" aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <span
          key={i}
          className={cn(
            "block rounded-[6px] bg-[var(--bg-tertiary)] motion-safe:animate-pulse",
            tall ? "h-[92px]" : "h-3",
            !tall && i === lines - 1 && "w-2/3",
          )}
        />
      ))}
    </div>
  );
}
