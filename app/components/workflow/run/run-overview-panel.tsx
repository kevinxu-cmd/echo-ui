import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Download, PenLine, Upload, UserCheck } from "lucide-react";

import { useTimeZone } from "~/hooks/use-time-zone";
import { formatDataroomBytes } from "~/components/dataroom/dataroom-data";
import { ConnectorFilePicker } from "~/components/workflow/run/connector-file-picker";
import { DataroomScopePicker } from "~/components/workflow/dataroom-scope-picker";
import { DataroomFilePicker } from "~/components/workflow/run/dataroom-file-picker";
import type { WorkflowConnectors } from "~/components/workflow/run/use-workflow-connectors";
import { downloadRunFile, RunFilePreviewButton, RunFilePreviewSection } from "~/components/workflow/run/run-file-preview-panel";

import { Button } from "~/components/ui/atoms/button";
import { PanelSection, PanelSections } from "~/components/ui/organisms/detail-panel";
import { Skeleton } from "~/components/ui/atoms/skeleton";
import { Callout } from "~/components/ui/molecules/callout";
import {
  CheckpointApprovalCard,
  rerunCandidatesFor,
  type ApprovalDraft,
} from "~/components/workflow/checkpoint-approval-card";
import { EmailApprovalBody } from "~/components/workflow/email-review";
import { YourTurnSection } from "~/components/workflow/run/your-turn-section";
import { DataBlock, StatusChip } from "~/components/workflow/step-io";
import { hasDataroomContext, OFF_DATAROOM_SELECTION } from "~/lib/dataroom-selection";
import { parseReviewPayload } from "~/lib/review-payload";
import {
  pickWorkflowRunFile,
  buildWorkflowFileRunInput,
  dataroomScopeFields,
  type WorkflowStepSaveTo,
  type WorkflowStepUpload,
} from "~/lib/workflow-file-run-input";
import { isTerminalRunStatus, stepDisplayName } from "~/lib/workflow-view";
import type {
  RunDetail,
  RunStepDetail,
  WorkflowRunError,
  WorkflowRunStatus,
} from "~/lib/workflows.mappers";
import {
  deriveTimingRows,
  deriveTotalsRows,
  formatRunInput,
  principalLine,
  statusSubline,
  type OverviewRow,
} from "./run-overview-logic";
import { presetErrorMessage } from "~/components/workflow/workflow-issues";
import { Tooltip } from "~/components/ui/molecules/tooltip";

const SECTION_CLASS =
  "flex shrink-0 flex-col gap-2 border-b border-solid border-[var(--color-border-subtle)] px-4 py-3";
/**
 * Every section the run overview can show, in the order the app ships them.
 * The approval and file cards are not among them: they are the run asking
 * someone to act, so they stay pinned at the top, open, where a folded or
 * re-sorted arrangement saved from an earlier run cannot bury them.
 */
const RUN_OVERVIEW_SECTIONS = ["status", "identity", "timing", "totals", "io", "error"] as const;
const CHIP_CLASS =
  "shrink-0 rounded-md shadow-elevation-0 bg-[var(--bg-tertiary)] px-[8px] py-[4px] text-[11px] font-medium text-[var(--text-secondary)]";

export type RunOverviewApproval = {
  step: RunStepDetail;
  canDecide: boolean;
  busy: boolean;
  onDecision: (stepId: string, decision: "approved" | "rejected", comment: string, editedInput?: string) => void;
  onRerun: (stepId: string, nodeIds: string[]) => void;
  onOpenReview: () => void;
  /** Shared with the review dialog, so both show and send the same override, comment and edits. */
  draft: ApprovalDraft;
  onDraftChange: (patch: Partial<ApprovalDraft>) => void;
};

function ReadOnlyApprovalCard({
  step,
  steps,
  showPayloads,
}: {
  step: RunStepDetail;
  steps: readonly RunStepDetail[];
  showPayloads: boolean;
}) {
  const { t } = useTranslation("common");
  const email = useMemo(() => parseReviewPayload(step.inputData), [step.inputData]);
  return (
    <>
      {showPayloads && step.inputData != null ? (
        email ? (
          <EmailApprovalBody payload={email} steps={steps} />
        ) : (
          <DataBlock label={t("workflow.run.inputUnderReview", "Input under review")} value={step.inputData} />
        )
      ) : null}
      <p className="text-small text-[var(--text-secondary)]">
        {t("workflow.run.waitingOnOwner", "Waiting on the run's owner to decide.")}
      </p>
    </>
  );
}

export type RunOverviewFileUpload = {
  step: RunStepDetail;
  canDecide: boolean;
  busy: boolean;
  onUpload: (stepId: string, file: WorkflowStepUpload) => void | Promise<unknown>;
  connectors?: WorkflowConnectors | null;
};

type FileStepActionCardProps = {
  step: RunStepDetail;
  submitting: boolean;
  onUpload: (stepId: string, file: WorkflowStepUpload) => void | Promise<unknown>;
  connectors?: WorkflowConnectors | null;
};

export function waitingFileOf(step: RunStepDetail): { fileId: string; filename: string; sizeBytes: number | null } | null {
  try {
    const parsed = JSON.parse(step.outputData ?? "") as Record<string, unknown>;
    if (typeof parsed.file_id !== "string") return null;
    return {
      fileId: parsed.file_id,
      filename: typeof parsed.filename === "string" ? parsed.filename : parsed.file_id,
      sizeBytes: typeof parsed.size_bytes === "number" ? parsed.size_bytes : null,
    };
  } catch {
    return null;
  }
}

function PresetFallbackReason({ step, destination }: { step: RunStepDetail; destination?: boolean }) {
  const { t } = useTranslation("common");
  let output: Record<string, unknown>;
  try {
    output = JSON.parse(step.outputData ?? "") as Record<string, unknown>;
  } catch {
    return null;
  }
  const code = typeof output.preset_error_code === "string" ? output.preset_error_code : null;
  const params =
    typeof output.preset_error_params === "object" && output.preset_error_params !== null
      ? (output.preset_error_params as Record<string, string | number>)
      : {};
  const fallback = typeof output.preset_error === "string" && output.preset_error.length > 0 ? output.preset_error : null;
  const reason = presetErrorMessage(code, params, fallback, t);
  if (!reason) return null;
  return (
    // Part of the card from the moment it renders, so it is not announced as news.
    <Callout variant="inline" tone="danger" announce="off" className="mt-1">
      {destination
        ? t("workflow.run.presetFailedDestination", { reason, defaultValue: "The destination didn't work: {{reason}}" })
        : t("workflow.run.presetFailed", { reason, defaultValue: "The source didn't work: {{reason}}" })}
    </Callout>
  );
}

function ConnectorsLoadError({ connectors }: { connectors?: WorkflowConnectors | null }) {
  const { t } = useTranslation("common");
  if (!connectors?.loadFailed) return null;
  return (
    <Callout variant="inline" tone="danger" className="mt-2">
      {t("workflow.run.connectorsLoadFailed", "Could not load connected storage.")}{" "}
      <button type="button" className="font-medium underline" onClick={connectors.load}>
        {t("workflow.run.retry", "Retry")}
      </button>
    </Callout>
  );
}

/** What a waiting file or inputs step asks for; the host supplies the section around it (`FileStepSection`). */
export function FileStepActionCard(props: FileStepActionCardProps) {
  if (props.step.nodeType === "agent") return <AgentInputsActionCard {...props} />;
  return props.step.nodeType === "file_download" ? <FileDownloadActionCard {...props} /> : <FileUploadActionCard {...props} />;
}

function inputsRequiredOf(step: RunStepDetail): {
  variables: string[];
  requiredInfo: string[];
  dataroomScope: boolean;
  reply: string;
} {
  try {
    const waiting = JSON.parse(step.outputData ?? "") as { inputs_required?: Record<string, unknown>; reply?: unknown };
    const asked = waiting.inputs_required ?? {};
    const names = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);
    return {
      variables: names(asked.variables),
      requiredInfo: names(asked.required_info),
      dataroomScope: asked.dataroom_scope === true,
      reply: typeof waiting.reply === "string" ? waiting.reply : "",
    };
  } catch {
    return { variables: [], requiredInfo: [], dataroomScope: false, reply: "" };
  }
}

function AgentInputsActionCard({ step, submitting, onUpload }: FileStepActionCardProps) {
  const { t } = useTranslation("common");
  const asked = useMemo(() => inputsRequiredOf(step), [step]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [selection, setSelection] = useState(OFF_DATAROOM_SELECTION);
  const complete =
    [...asked.variables, ...asked.requiredInfo].every((name) => (values[name] ?? "").trim()) &&
    (!asked.dataroomScope || hasDataroomContext(selection));
  const missingAfterRun = asked.requiredInfo.length > 0;
  const filled = (names: string[]) => Object.fromEntries(names.map((name) => [name, (values[name] ?? "").trim()]));
  const field = (name: string) => (
    <label key={name} className="flex flex-col gap-1">
      <span className="text-small font-medium text-[var(--text-secondary)]">{name}</span>
      <textarea
        value={values[name] ?? ""}
        onChange={(e) => setValues((prev) => ({ ...prev, [name]: e.target.value }))}
        rows={2}
        className="w-full resize-y rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2.5 py-1.5 text-small text-[var(--text-primary)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      />
    </label>
  );

  return (
    <div className="flex flex-col">
      <p className="text-small text-[var(--text-secondary)]">
        {missingAfterRun
          ? t(
              "workflow.run.requiredInfoMissingHint",
              "{{name}} couldn't find these. What you type is added to its reply for the next step.",
              { name: stepDisplayName(step) },
            )
          : t("workflow.run.inputsRequiredHint", "{{name}} needs these before it starts.", { name: stepDisplayName(step) })}
      </p>
      {missingAfterRun && asked.reply ? (
        <div className="mt-3 max-h-[240px] overflow-auto">
          <DataBlock label={t("workflow.run.agentReply", "What the agent found")} value={asked.reply} />
        </div>
      ) : null}
      <div className="mt-3 flex flex-col gap-2">
        {[...asked.variables, ...asked.requiredInfo].map(field)}
      </div>

      {asked.dataroomScope ? (
        <>
          <p className="mt-3 text-small text-[var(--text-muted)]">
            {t("workflow.run.dataroomScopeHint", "Choose the Data Room folders and files the agent should search.")}
          </p>
          <div className="mt-2 rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] p-2">
            <DataroomScopePicker value={selection} onChange={setSelection} />
          </div>
        </>
      ) : null}
      <Button
        size="sm"
        variant="primary"
        className="mt-3 self-start"
        disabled={submitting || !complete}
        onClick={() =>
          onUpload(step.id, {
            agent_inputs: {
              variables: filled(asked.variables),
              ...(asked.requiredInfo.length > 0 ? { required_info: filled(asked.requiredInfo) } : {}),
              ...(asked.dataroomScope ? { dataroom_scope: dataroomScopeFields(selection) } : {}),
            },
          })
        }
      >
        {t("workflow.run.inputsContinue", "Continue")}
      </Button>
    </div>
  );
}

function FileDownloadActionCard({ step, submitting, onUpload, connectors }: FileStepActionCardProps) {
  const { t } = useTranslation("common");
  const [target, setTarget] = useState<"dataroom" | "cloud" | null>(null);
  const [pending, setPending] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  useEffect(() => connectors?.load(), [connectors]);
  const file = waitingFileOf(step);
  const busy = submitting || pending;
  const saveConnections = (connectors?.connections ?? []).filter((c) => c.canSave === true);
  const submitSaveTo = (saveTo: WorkflowStepSaveTo) =>
    Promise.resolve(onUpload(step.id, { save_to: saveTo })).finally(() => setPending(false));
  const save = (saveTo: WorkflowStepSaveTo) => {
    if (busy) return;
    setPending(true);
    setTarget(null);
    setDownloadError(null);
    void submitSaveTo(saveTo);
  };
  const downloadThenSave = async (fileId: string, filename: string) => {
    if (busy) return;
    setPending(true);
    setTarget(null);
    setDownloadError(null);
    if (!(await downloadRunFile(fileId, filename))) {
      setPending(false);
      setDownloadError(t("workflow.run.downloadFailed", "Download failed. Try again."));
      return;
    }
    await submitSaveTo({ kind: "local" });
  };

  return (
    <div className="flex flex-col">
      <PresetFallbackReason step={step} destination />
      {file != null ? (
        <p className="mt-2 text-small font-medium text-[var(--text-secondary)] first:mt-0">
          {file.filename}
          {file.sizeBytes != null ? (
            <span className="ml-1.5 font-normal text-[var(--text-muted)]">{formatDataroomBytes(file.sizeBytes)}</span>
          ) : null}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2 first:mt-0">
        {file != null ? (
          <Button size="sm" variant="primary" disabled={busy} onClick={() => void downloadThenSave(file.fileId, file.filename)}>
            {t("workflow.run.download", "Download")}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="outline"
          onClick={() => setTarget(target === "dataroom" ? null : "dataroom")}
          disabled={submitting}
        >
          {t("workflow.run.saveToDataroom", "Save to Data Room")}
        </Button>
        {connectors != null && saveConnections.length > 0 ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setTarget(target === "cloud" ? null : "cloud")}
            disabled={submitting}
          >
            {t("workflow.run.saveToConnectedStorage", "Save to connected storage")}
          </Button>
        ) : null}
      </div>
      <ConnectorsLoadError connectors={connectors} />
      {downloadError != null ? (
        <Callout variant="inline" tone="danger" className="mt-2">
          {downloadError}
        </Callout>
      ) : null}
      {target === "dataroom" ? (
        <div className="mt-3 rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] p-2">
          <DataroomFilePicker disabled={submitting} onSelectFolder={(folderId) => save({ kind: "dataroom", folder_id: folderId })} />
        </div>
      ) : null}
      {target === "cloud" && connectors != null ? (
        <div className="mt-3 rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] p-3">
          <ConnectorFilePicker
            connections={saveConnections}
            onBrowse={connectors.browse}
            onSelectFolder={async (connectionId, path) =>
              save({ kind: "cloud", connection_id: connectionId, folder_id: path || null })
            }
            onClose={() => setTarget(null)}
          />
        </div>
      ) : null}
    </div>
  );
}

function FileUploadActionCard({ step, submitting, onUpload, connectors }: FileStepActionCardProps) {
  const { t } = useTranslation("common");
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showConnector, setShowConnector] = useState(false);
  const [showDataroom, setShowDataroom] = useState(false);
  useEffect(() => connectors?.load(), [connectors]);

  const handlePick = async () => {
    const file = await pickWorkflowRunFile();
    if (file == null) return;
    setError(null);
    try {
      const payload = await buildWorkflowFileRunInput(file);
      setFileName(file.name);
      onUpload(step.id, payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("workflow.couldNotReadFile", "Could not read that file."));
    }
  };

  return (
    <div className="flex flex-col">
      <p className="text-small text-[var(--text-secondary)]">
        {t("workflow.run.waitingForFile", "This step is waiting for a file to continue.")}
      </p>
      <PresetFallbackReason step={step} />
      {fileName != null ? (
        <p className="mt-1 text-small font-medium text-[var(--text-secondary)]">{fileName}</p>
      ) : null}
      {error != null ? (
        <Callout variant="inline" tone="danger" className="mt-1">
          {error}
        </Callout>
      ) : null}
      {/* Wraps: three labels do not fit one line of a narrow panel, and squeezed they break mid-label. */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" onClick={handlePick} disabled={submitting}>
          {submitting ? t("workflow.run.uploading", "Uploading…") : t("workflow.run.chooseFile", "Choose file")}
        </Button>
        {connectors != null && connectors.connections.length > 0 ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setShowConnector(!showConnector);
              setShowDataroom(false);
            }}
            disabled={submitting}
          >
            {t("workflow.run.connectedStorage", "Connected storage")}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setShowDataroom(!showDataroom);
            setShowConnector(false);
          }}
          disabled={submitting}
        >
          {t("workflow.run.fromDataroom", "From Data Room")}
        </Button>
      </div>
      <ConnectorsLoadError connectors={connectors} />
      {showDataroom ? (
        <div className="mt-3 rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] p-2">
          <DataroomFilePicker
            disabled={submitting}
            onSelect={(file) => {
              setError(null);
              setFileName(file.name);
              setShowDataroom(false);
              onUpload(step.id, { document_id: file.id });
            }}
          />
        </div>
      ) : null}
      {showConnector && connectors != null ? (
        <div className="mt-3 rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] p-3">
          <ConnectorFilePicker
            connections={connectors.connections}
            onBrowse={connectors.browse}
            onSelectFile={async (connectionId, fileId, name) => {
              const picked = await connectors.downloadFile(connectionId, fileId, name);
              setError(null);
              setFileName(picked.filename);
              onUpload(step.id, picked);
            }}
            onClose={() => setShowConnector(false)}
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * The section around a waiting file or inputs step. A viewer who cannot act sees who the run waits on
 * instead of the controls.
 */
export function FileStepSection({
  step,
  nodeName,
  canDecide,
  children,
}: {
  step: RunStepDetail;
  nodeName?: string;
  canDecide: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation("common");
  const name = stepDisplayName(step, nodeName);
  const inputs = step.nodeType === "agent";
  const download = step.nodeType === "file_download";
  const Icon = inputs ? PenLine : download ? Download : Upload;
  return (
    <YourTurnSection
      tone={inputs ? "yellow" : "blue"}
      icon={<Icon className="size-4 shrink-0" strokeWidth={2} aria-hidden />}
      title={name}
      kind={
        inputs
          ? t("home.review.inputs", "Inputs")
          : download
            ? t("home.review.fileReady", "File ready")
            : t("home.review.fileNeeded", "File needed")
      }
      ariaLabel={
        inputs
          ? inputsRequiredOf(step).requiredInfo.length > 0
            ? t("workflow.run.requiredInfoMissing", "Missing information")
            : t("workflow.run.inputsRequired", "Fill in before this step runs")
          : download
            ? t("workflow.run.saveChoiceAria", "Choose where to save for {{name}}", { name })
            : t("workflow.run.fileUploadNeededFor", "File upload needed for {{name}}", { name })
      }
      yours={canDecide}
    >
      {canDecide ? (
        children
      ) : (
        <p className="text-small text-[var(--text-secondary)]">
          {inputs
            ? t("workflow.run.waitingOnOwnerInputs", "Waiting on the run's owner to fill in this step's inputs.")
            : download
              ? t("workflow.run.waitingOnOwnerSave", "Waiting on the run's owner to choose where to save the file.")
              : t("workflow.run.waitingOnOwnerUpload", "Waiting on the run's owner to upload a file.")}
        </p>
      )}
    </YourTurnSection>
  );
}

function RowList({ rows }: { rows: OverviewRow[] }) {
  const { t } = useTranslation("common");
  return (
    <dl className="m-0 flex flex-col gap-1">
      {rows.map((row) => (
        <div key={row.key} className="flex items-baseline justify-between gap-2">
          <dt className="shrink-0 text-small text-[var(--text-muted)]">
            {t(`workflow.run.row.${row.key}`, row.label)}
          </dt>
          <dd className="m-0 min-w-0 truncate text-right text-small font-medium text-[var(--text-primary)] tabular-nums">
            {row.value}
            {row.sub ? (
              <span
                className="ml-1.5 font-normal text-[var(--text-muted)]"
                style={row.tone === "warn" ? { color: "var(--accent-dark-yellow)" } : undefined}
              >
                {row.sub}
              </span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function RunOverviewPanel({
  detail,
  steps,
  status,
  runError,
  streaming,
  onSelectNode,
  approval,
  fileUploadAction = null,
  showPayloads = true,
  versionLabel,
  onOpenRun,
  nodeNames,
}: {
  detail: RunDetail | null;
  steps: RunStepDetail[];
  status: WorkflowRunStatus | null;
  runError: WorkflowRunError | null;
  streaming: boolean;
  onSelectNode: (nodeId: string) => void;
  approval: RunOverviewApproval | null;
  fileUploadAction?: RunOverviewFileUpload | null;
  showPayloads?: boolean;
  versionLabel?: string | null;
  onOpenRun?: (runId: string) => void;
  /** Canvas names by node id, so a waiting step is headed by its own name, as on Home. */
  nodeNames?: ReadonlyMap<string, string>;
}) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const versionText = versionLabel ?? null;
  const effectiveStatus = status ?? detail?.status ?? null;
  const live = effectiveStatus != null && !isTerminalRunStatus(effectiveStatus);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [live]);

  const approvalSection =
    approval != null ? (
      <YourTurnSection
        tone="yellow"
        icon={<UserCheck className="size-4 shrink-0" strokeWidth={2} aria-hidden />}
        title={stepDisplayName(approval.step, nodeNames?.get(approval.step.nodeId))}
        kind={t("workflow.run.approval", "Approval")}
        ariaLabel={t("workflow.run.approvalNeededFor", "Approval needed for {{name}}", {
          name: stepDisplayName(approval.step, nodeNames?.get(approval.step.nodeId)),
        })}
        yours={approval.canDecide}
      >
        {approval.canDecide ? (
          <CheckpointApprovalCard
            key={approval.step.id}
            runId={detail?.id ?? ""}
            step={approval.step}
            steps={steps}
            submitting={approval.busy}
            rerunCandidates={rerunCandidatesFor(steps, approval.step.nodeId)}
            draft={approval.draft}
            onDraftChange={approval.onDraftChange}
            onDecide={(_runId, stepId, decision, comment, editedInput) =>
              approval.onDecision(stepId, decision, comment, editedInput)
            }
            onOpenReview={approval.onOpenReview}
            onRerun={(_runId, stepId, nodeIds) => approval.onRerun(stepId, nodeIds)}
          />
        ) : (
          <ReadOnlyApprovalCard step={approval.step} steps={steps} showPayloads={showPayloads} />
        )}
      </YourTurnSection>
    ) : null;

  const fileUploadSection =
    fileUploadAction != null ? (
      <FileStepSection
        step={fileUploadAction.step}
        nodeName={nodeNames?.get(fileUploadAction.step.nodeId)}
        canDecide={fileUploadAction.canDecide}
      >
        <FileStepActionCard
          step={fileUploadAction.step}
          submitting={fileUploadAction.busy}
          onUpload={fileUploadAction.onUpload}
          connectors={fileUploadAction.connectors}
        />
      </FileStepSection>
    ) : null;

  if (detail == null) {
    return (
      <>
        {approvalSection}
        {fileUploadSection}
        <PanelSections
          panel="run-overview"
          order={RUN_OVERVIEW_SECTIONS}
          sections={{
            status: (
              <PanelSection label={t("workflow.run.status", "Status")}>
                <div className="flex items-center justify-between gap-2">
                  {effectiveStatus != null ? (
                    <StatusChip status={effectiveStatus} />
                  ) : (
                    <Skeleton className="h-5 w-24 rounded-full" />
                  )}
                  {streaming ? (
                    <Tooltip label={t("workflow.run.live", "Live")}>
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-[var(--accent-blue)] motion-safe:animate-pulse"
                        aria-hidden
                      />
                    </Tooltip>
                  ) : null}
                </div>
              </PanelSection>
            ),
          }}
        />
        <section className={SECTION_CLASS} aria-busy="true">
          <Skeleton className="w-16" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-32" />
        </section>
        <section className={SECTION_CLASS} aria-busy="true">
          <Skeleton className="w-14" />
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-4 w-28" />
        </section>
      </>
    );
  }

  const timingRows = deriveTimingRows(detail, effectiveStatus, nowMs, timeZone);
  const totalsRows = deriveTotalsRows(detail, steps);
  const inputJson = formatRunInput(detail.input);
  const errorSourceNodeId = runError?.sourceNodeId ?? null;

  return (
    <>
      {approvalSection}
      {fileUploadSection}
      <PanelSections
        panel="run-overview"
        order={RUN_OVERVIEW_SECTIONS}
        sections={{
          status: (
            <PanelSection label={t("workflow.run.status", "Status")}>
              <StatusChip status={effectiveStatus ?? detail.status} />
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-disabled)] tabular-nums">
                {streaming ? (
                  <span
                    className="size-1.5 shrink-0 rounded-full bg-[var(--accent-blue)] motion-safe:animate-pulse"
                    aria-hidden
                  />
                ) : null}
                <span className="min-w-0 truncate">
                  {statusSubline(streaming, effectiveStatus, detail.runNumber)}
                </span>
              </p>
            </PanelSection>
          ),

          identity: (
            <PanelSection label={t("workflow.run.identity", "Identity")}>
              <div className="flex flex-wrap items-center gap-1.5">
                {versionText != null ? <span className={CHIP_CLASS}>{versionText}</span> : null}
                <span className={CHIP_CLASS}>{detail.triggerType}</span>
              </div>
              <p className="min-w-0 truncate text-small text-[var(--text-secondary)]">
                {principalLine(detail.triggerType, detail.createdByName)}
              </p>
              {detail.retriedFromRunId && onOpenRun ? (
                <button
                  type="button"
                  onClick={() => detail.retriedFromRunId && onOpenRun(detail.retriedFromRunId)}
                  className="w-fit cursor-pointer text-small text-[var(--text-secondary)] underline underline-offset-2 transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  {t("workflow.run.resumedFromRun", "Resumed from an earlier run")}
                </button>
              ) : null}
            </PanelSection>
          ),

          timing: (
            <PanelSection label={t("workflow.run.timing", "Timing")}>
              <RowList rows={timingRows} />
            </PanelSection>
          ),

          totals: (
            <PanelSection label={t("workflow.run.totals", "Totals")}>
              <RowList rows={totalsRows} />
            </PanelSection>
          ),

          io: (
            <PanelSection
              label={t("workflow.run.inputOutput", "Input / output")}
              trailing={<RunFilePreviewButton input={detail.input} />}
            >
              <RunFilePreviewSection input={detail.input} />
              {!showPayloads ? (
                <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                  {t("workflow.run.ioPrivacy", "Inputs and outputs open only on runs you started, or if you can edit this workflow.")}
                </p>
              ) : inputJson != null || detail.output != null ? (
                <div className="flex flex-col gap-1">
                  {inputJson != null ? <DataBlock label={t("workflow.run.input", "Input")} value={inputJson} /> : null}
                  {detail.output != null ? <DataBlock label={t("workflow.run.output", "Output")} value={detail.output} /> : null}
                </div>
              ) : (
                <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                  {t("workflow.run.noIoRecorded", "No input or output recorded.")}
                </p>
              )}
            </PanelSection>
          ),

          error: runError != null ? (
            <PanelSection label={t("workflow.run.error", "Error")}>
              <Callout
                tone="danger"
                title={runError.type || undefined}
                action={
                  errorSourceNodeId != null ? (
                    <button
                      type="button"
                      onClick={() => onSelectNode(errorSourceNodeId)}
                      className="w-fit rounded-[4px] font-medium underline decoration-dotted underline-offset-2 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                    >
                      {t("workflow.run.jumpToFailed", "Jump to failed node")}
                    </button>
                  ) : undefined
                }
              >
                {runError.message ? <p className="break-words">{runError.message}</p> : null}
              </Callout>
            </PanelSection>
          ) : null,
        }}
      />
    </>
  );
}
