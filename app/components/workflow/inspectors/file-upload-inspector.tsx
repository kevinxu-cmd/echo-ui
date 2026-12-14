import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Upload } from "lucide-react";
import type { RunStepDetail } from "~/lib/workflows.mappers";
import { Button } from "~/components/ui/atoms/button";
import { PanelSection, PanelSections } from "~/components/ui/organisms/detail-panel";
import { fileNodeTitle, type FileDownloadDestination, type FileUploadSource } from "~/components/workflow/canvas-model";
import { ConnectorFilePicker } from "~/components/workflow/run/connector-file-picker";
import { DataroomFilePicker } from "~/components/workflow/run/dataroom-file-picker";
import { useWorkflowConnectors } from "~/components/workflow/run/use-workflow-connectors";
import { WorkflowInspectorRunIO } from "~/components/workflow/inspectors/run-io";
import { RunFilePreviewButton, RunFilePreviewSection } from "~/components/workflow/run/run-file-preview-panel";
import {
  WORKFLOW_INSPECTOR_TEXTAREA_CLASS,
  WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS,
  WORKFLOW_SIDEBAR_HEADING_TITLE_CLASS,
} from "~/components/workflow/canvas";
import { OverlayScrollArea } from "~/components/ui/atoms/overlay-scroll-area";

function stepDataAsRecord(step: RunStepDetail | null | undefined): Record<string, unknown> | null {
  if (!step) return null;
  const raw = step.outputData ?? step.inputData;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

const FILE_INSPECTOR_SECTIONS = ["node", "preset", "instructions", "file", "run"] as const;

export type FilePresetChange = { source?: FileUploadSource; destination?: FileDownloadDestination };

function FilePresetSection({
  download,
  location,
  onChange,
}: {
  download: boolean;
  location: string | null;
  onChange: (next: FilePresetChange) => void;
}) {
  const { t } = useTranslation("common");
  const connectors = useWorkflowConnectors();
  const [choosing, setChoosing] = useState(false);
  const [picker, setPicker] = useState<"dataroom" | "cloud" | null>(null);
  useEffect(() => connectors.load(), [connectors]);
  const connections = download ? connectors.connections.filter((c) => c.canSave === true) : connectors.connections;
  const connectionName = (id: string) => connections.find((c) => c.id === id)?.displayName ?? "";
  const pick = (next: FilePresetChange) => {
    onChange(next);
    setPicker(null);
    setChoosing(false);
  };
  const showChooser = location == null || choosing;
  const missing = location == null;
  const hintId = useId();

  return (
    <PanelSection
      variant="label"
      role="group"
      aria-required="true"
      aria-invalid={missing || undefined}
      aria-describedby={missing ? hintId : undefined}
      label={download ? t("workflow.presetFolder", "Folder to save to") : t("workflow.presetFile", "File to read")}
      adornment={
        <span
          className="inline-flex items-center rounded-md shadow-elevation-0 px-[8px] py-[4px] text-caption font-semibold leading-none"
          style={{
            color: "var(--accent-red)",
            backgroundColor: "color-mix(in srgb, var(--accent-red) 10%, transparent)",
          }}
        >
          {t("workflow.input.required", "Required")}
        </span>
      }
      // The chooser rows read as one control, so they keep the wider rhythm.
      gapClassName="gap-2"
    >
      {location != null ? (
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-small font-medium text-[var(--text-secondary)]">{location}</p>
          <Button size="sm" variant="link" onClick={() => setChoosing(!choosing)}>
            {t("workflow.presetReplace", "Replace")}
          </Button>
        </div>
      ) : (
        <p id={hintId} className="text-small font-medium text-[var(--accent-red)]">
          {download ? t("workflow.presetFolderMissing", "Choose a folder to save to") : t("workflow.presetFileMissing", "Choose a file to read")}
        </p>
      )}
      {showChooser ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setPicker(picker === "dataroom" ? null : "dataroom")}>
            {download ? t("workflow.run.saveToDataroom", "Save to Data Room") : t("workflow.run.fromDataroom", "From Data Room")}
          </Button>
          {connections.length > 0 ? (
            <Button size="sm" variant="secondary" onClick={() => setPicker(picker === "cloud" ? null : "cloud")}>
              {t("workflow.run.connectedStorage", "Connected storage")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {showChooser && picker === "dataroom" ? (
        <div className="rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] p-2">
          {download ? (
            <DataroomFilePicker
              disabled={false}
              onSelectFolder={(folderId, folderName) =>
                pick({
                  destination: {
                    kind: "dataroom",
                    folderId,
                    location: folderName || t("workflow.presetDefaultFolder", "My default folder"),
                  },
                })
              }
            />
          ) : (
            <DataroomFilePicker
              disabled={false}
              onSelect={(file) => pick({ source: { kind: "dataroom", documentId: file.id, location: file.name } })}
            />
          )}
        </div>
      ) : null}
      {showChooser && picker === "cloud" ? (
        <div className="rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] p-3">
          <ConnectorFilePicker
            connections={connections}
            onBrowse={connectors.browse}
            {...(download
              ? {
                  onSelectFolder: async (connectionId: string, path: string) =>
                    pick({
                      destination: {
                        kind: "cloud",
                        connectionId,
                        folderId: path || null,
                        location: [connectionName(connectionId), path].filter(Boolean).join(" / "),
                      },
                    }),
                }
              : {
                  onSelectFile: async (connectionId: string, fileId: string, fileName: string) =>
                    pick({
                      source: {
                        kind: "cloud",
                        connectionId,
                        fileId,
                        location: [connectionName(connectionId), fileName].filter(Boolean).join(" / "),
                      },
                    }),
                })}
            onClose={() => setPicker(null)}
          />
        </div>
      ) : null}
    </PanelSection>
  );
}

export function WorkflowFileUploadInspectorPanel({
  runStep = null,
  nodeLabels,
  nodeId,
  download = false,
  prompt,
  onPromptChange,
  preset = false,
  presetLocation = null,
  onPresetChange,
}: {
  runStep?: RunStepDetail | null;
  nodeLabels?: Record<string, string>;
  nodeId?: string;
  download?: boolean;
  prompt?: string;
  onPromptChange?: (prompt: string) => void;
  preset?: boolean;
  presetLocation?: string | null;
  onPresetChange?: (next: FilePresetChange) => void;
}) {
  const { t } = useTranslation("common");
  const fileRecord = stepDataAsRecord(runStep);
  const NodeIcon = download ? Download : Upload;
  const isPreset = preset && onPresetChange != null;
  const title = fileNodeTitle({ download, preset: isPreset });
  const subtitle = download
    ? isPreset
      ? t("workflow.palette.fileDownloadPresetDesc", "Save to a chosen folder on every run")
      : t("workflow.asksWhereToSave", "Asks where to save")
    : isPreset
      ? t("workflow.palette.fileUploadPresetDesc", "Read a chosen file on every run")
      : t("workflow.fileUploadPause", "Pauses the run for a file upload");
  const detail = download
    ? isPreset
      ? t("workflow.presetDownloadDetail", "Each run saves the latest file to the chosen folder and continues without pausing. If saving fails, the run pauses so someone can save it manually.")
      : t("workflow.fileDownloadDetail", "When a run reaches this node it waits until someone downloads the latest file or saves it to the Data Room or connected storage.")
    : isPreset
      ? t("workflow.presetUploadDetail", "Each run reads the chosen file and continues without pausing. If the file can't be read, the run pauses for a manual upload.")
      : t("workflow.fileUploadDetail", "When a run reaches this node it waits until someone uploads a file. The file content is passed downstream as text.");

  return (
    <div role="region" className="flex h-full min-h-0 w-full flex-col overflow-hidden" aria-label={title}>
      <OverlayScrollArea viewportClassName="flex flex-col">
        <PanelSections
          panel="node-file"
          order={FILE_INSPECTOR_SECTIONS}
          sections={{
            node: (
              <PanelSection
                variant="label"
                label={t("workflow.node", "Node")}
                trailing={<RunFilePreviewButton input={fileRecord} />}
              >
                <div className="flex w-full items-start gap-2 px-1 py-1">
                  <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-px">
                    <NodeIcon className="size-[19px] shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
                  </div>
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-0.5">
                    <p className={`${WORKFLOW_SIDEBAR_HEADING_TITLE_CLASS} text-[var(--text-secondary)]`}>
                      {title}
                    </p>
                    <p className={`${WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS} text-[var(--text-muted)]`}>
                      {subtitle}
                    </p>
                  </div>
                </div>
                <p className={`${WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS} text-[var(--text-muted)]`}>
                  {detail}
                </p>
              </PanelSection>
            ),

            preset: isPreset ? (
              <FilePresetSection download={download} location={presetLocation} onChange={onPresetChange} />
            ) : null,

            instructions: download && onPromptChange ? (
              <PanelSection
                variant="label"
                label={t("workflow.instructions", "Instructions")}
                labelFor={`workflow-file-download-prompt-${nodeId ?? ""}`}
              >
                <textarea
                  id={`workflow-file-download-prompt-${nodeId ?? ""}`}
                  value={prompt ?? ""}
                  onChange={(e) => onPromptChange(e.target.value)}
                  placeholder={t("workflow.fileDownloadPromptPlaceholder", "Shown to the person choosing where to save")}
                  rows={4}
                  className={WORKFLOW_INSPECTOR_TEXTAREA_CLASS}
                />
              </PanelSection>
            ) : null,

            file: fileRecord ? (
              <PanelSection
                variant="label"
                label={download ? t("workflow.fileToSave", "File to save") : t("workflow.uploadedFile", "Uploaded file")}
              >
                <RunFilePreviewSection input={fileRecord} />
              </PanelSection>
            ) : null,

            run: runStep != null ? <WorkflowInspectorRunIO step={runStep} nodeLabels={nodeLabels} /> : null,
          }}
        />
      </OverlayScrollArea>
    </div>
  );
}
