/**
 * Trigger inspector for the workflow editor panel host. Owns the trigger-node
 * configuration surface (kind picker grid, schedule/webhook/event editors, the
 * add-trigger control) plus the panel body rendered in the route aside when a
 * trigger node is selected. Shared low-level helpers/constants stay in
 * `canvas.tsx` and are imported here; the arrow of dependency runs
 * `trigger-inspector.tsx -> canvas.tsx`, never the reverse.
 */
import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlarmClock,
  Bot,
  ChevronDown,
  ChevronRight,
  Clock4,
  Play,
  Plus,
  Radio,
  Upload,
  Webhook,
  X,
  Zap,
} from "lucide-react";
import { ProviderIcon } from "~/components/icons/provider-icon";
import { PanelSection, PanelSections } from "~/components/ui/organisms/detail-panel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/molecules/select";
import { timeZoneLabel } from "~/utils/time-zones";
import type {
  CanvasAgent,
  CanvasNodeKind,
  CanvasTrigger,
  CanvasTriggerNodePatch,
  TriggerDefinition,
  TriggerDefinitionPatch,
  TriggerPickerKind,
  WorkflowEdge,
  WorkflowLibraryAgentOption,
} from "~/components/workflow/canvas-model";
import { defaultsForTriggerKind } from "~/components/workflow/canvas-model";
import type { RunStepDetail } from "~/lib/workflows.mappers";
import { workflowWebhookCurl } from "~/lib/workflow-api-invoke";
import { WorkflowInspectorRunIO } from "~/components/workflow/inspectors/run-io";
import { RunFilePreviewButton, RunFilePreviewSection } from "~/components/workflow/run/run-file-preview-panel";
import {
  WorkflowApiInvokeContext,
  WorkflowOtherTriggerRow,
  WorkflowScheduleDayOfMonthComboboxRow,
  WorkflowScheduleTimeComboboxRow,
  WorkflowTriggerKindTile,
  WORKFLOW_AGENT_ICON_BADGE_CLASS,
  WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS,
  WORKFLOW_SIDEBAR_HEADING_TITLE_CLASS,
  workflowWeekdayChips,
  WORKFLOW_ZAP_SOLID,
  workflowAgentNodeTitle,
  workflowAgentVisualByLabel,
  workflowFormatScheduleSummary,
  workflowHasScheduleConfig,
  workflowNodeKey,
  workflowScheduleFullyConfigured,
  workflowTimezoneSelectOptionsForDef,
  workflowToggleWeekday,
  workflowTriggerNodePrimaryLabel,
  workflowTriggerPrimaryLabel,
} from "~/components/workflow/canvas";
import { Field, FieldLabel } from "~/components/ui/molecules/field";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { OverlayScrollArea } from "~/components/ui/atoms/overlay-scroll-area";
import { MENU_SURFACE_CLASS } from "~/components/ui/molecules/menu";
import { cn } from "~/utils/cn";

/** Empty trigger picker: Webhook / Schedule / Manual (other kinds hidden - no ingress yet). */
function WorkflowTriggerKindPickerGrid({
  onPickKind,
}: {
  onPickKind: (kind: TriggerPickerKind) => void;
}) {
  const { t } = useTranslation("common");
  return (
    <div
      className="grid w-full grid-cols-2 gap-1"
      role="group"
      aria-label={t("workflow.trigger.chooseHowStarts", "Choose how this workflow starts")}
    >
      <WorkflowTriggerKindTile
        label={t("workflow.webhook", "Webhook")}
        description={t("workflow.webhookDesc", "External POST to a URL")}
        Icon={Webhook}
        onClick={() => onPickKind("webhook")}
      />
      <WorkflowTriggerKindTile
        label={t("workflow.schedule", "Schedule")}
        description={t("workflow.scheduleDesc", "Run on a cron")}
        Icon={Clock4}
        emphasized
        onClick={() => onPickKind("schedule")}
      />
      <WorkflowTriggerKindTile
        label={t("workflow.manual", "Manual")}
        description={t("workflow.manualDesc", "Start it yourself from Run mode")}
        Icon={Play}
        onClick={() => onPickKind("manual")}
      />
      <WorkflowTriggerKindTile
        label={t("workflow.fileUpload", "File Upload")}
        description={t("workflow.fileUploadDesc", "Upload a file on Run")}
        Icon={Upload}
        onClick={() => onPickKind("file_upload")}
      />
    </div>
  );
}

/** Webhook config: URL, secret, sample curl. Header matches the schedule /
 *  manual / file-upload / event cards — kind icon, title, subtitle, and the same
 *  X to take the trigger off the node. */
function WorkflowWebhookLyzrPanel({
  webhookUrl,
  hasWebhookToken,
  webhookTokenRedacted = null,
  onRemove,
  onGenerateSecret,
  generatingSecret = false,
}: {
  webhookUrl: string | null;
  hasWebhookToken: boolean;
  webhookTokenRedacted?: string | null;
  onRemove: () => void;
  /** Mint/rotate the draft webhook secret (plaintext shown once by the host). */
  onGenerateSecret?: () => void;
  generatingSecret?: boolean;
}) {
  const { t } = useTranslation("common");
  const secretHintId = useId();
  const [copiedField, setCopiedField] = useState<"url" | "secret" | "curl" | null>(null);
  const endpointDisplay = webhookUrl ?? "https://api.example/hooks/workflows/execute";
  const secretDisplay = hasWebhookToken
    ? webhookTokenRedacted ?? "••••••••"
    : t("workflow.trigger.notGeneratedYet", "Not generated yet");
  const curl = workflowWebhookCurl(endpointDisplay, {
    secretPlaceholder: "<your-secret>",
  });

  const copyText = (field: "url" | "secret" | "curl", value: string) => {
    if (!navigator.clipboard?.writeText) return;
    if (field === "url" && !webhookUrl) return;
    if (field === "secret") return; // never copy masked secret from inspector
    void navigator.clipboard.writeText(value).then(() => {
      setCopiedField(field);
      window.setTimeout(() => setCopiedField((cur) => (cur === field ? null : cur)), 2000);
    });
  };

  return (
    // px/py match the schedule card exactly — a node can hold both, and they
    // stack directly on top of each other in this list.
    <div className="flex w-full flex-col gap-3 rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] px-[13px] py-[9px]">
      <div className="flex w-full items-start gap-2">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border-[1.6px] border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-[1.6px]">
          <Webhook className="size-[19.2px] text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p
            className="text-body font-medium text-[var(--text-primary)]"
          >
            {t("workflow.webhook", "Webhook")}
          </p>
          <p
            className="text-small font-medium leading-[1.25] text-[var(--text-muted)]"
          >
            {t("workflow.webhookInvokeDesc", "Invoke this workflow via webhook from external services")}
          </p>
        </div>
        <Tooltip label={t("workflow.trigger.remove.webhook", "Remove this webhook trigger from the node")}>
          <button
            type="button"
            aria-label={t("workflow.trigger.remove.webhook", "Remove this webhook trigger from the node")}
            onClick={onRemove}
            className="flex h-8 w-8 shrink-0 items-center justify-center self-start rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            <X className="size-4" strokeWidth={2} aria-hidden />
          </button>
        </Tooltip>
      </div>

      <Field label={t("workflow.webhookUrl", "Webhook URL")}>
        {(control) => (
          <div className="flex items-center gap-2">
            <input
              {...control}
              readOnly
              value={endpointDisplay}
              className="h-9 min-w-0 flex-1 rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-3 font-mono text-small text-[var(--text-primary)]"
            />
            <button
              type="button"
              disabled={!webhookUrl}
              onClick={() => webhookUrl && copyText("url", webhookUrl)}
              className="shrink-0 rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-2.5 py-1.5 text-small font-medium text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {copiedField === "url" ? t("workflow.copied", "Copied") : t("workflow.copy", "Copy")}
            </button>
          </div>
        )}
      </Field>

      <div className="flex flex-col gap-1">
        <Field label={t("workflow.webhookSecret", "Webhook Secret")}>
          {(control) => (
            <div className="flex items-center gap-2">
              <input
                {...control}
                aria-describedby={secretHintId}
                readOnly
                value={secretDisplay}
                className="h-9 min-w-0 flex-1 rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-3 font-mono text-small text-[var(--text-primary)]"
              />
              {onGenerateSecret ? (
                <button
                  type="button"
                  disabled={generatingSecret}
                  onClick={onGenerateSecret}
                  className="shrink-0 rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-2.5 py-1.5 text-small font-medium text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {generatingSecret
                    ? "…"
                    : hasWebhookToken
                      ? t("workflow.regenerate", "Regenerate")
                      : t("workflow.generate", "Generate")}
                </button>
              ) : (
                <Tooltip label={t("workflow.trigger.shownOnce", "Shown once on generate or regenerate")}>
                  <span
                    className="shrink-0 text-small font-medium text-[var(--text-disabled)]"
                  >
                    {t("workflow.copy", "Copy")}
                  </span>
                </Tooltip>
              )}
            </div>
          )}
        </Field>
        <p id={secretHintId} className="text-[11px] leading-[1.4] text-[var(--text-muted)]">
          {t("workflow.webhookSecretHintPrefix", "Callers must include this in the")}{" "}
          <code className="font-mono text-[11px]">x-webhook-secret</code>{" "}
          {t("workflow.webhookSecretHintSuffix", "header.")}
          {hasWebhookToken
            ? " " + t("workflow.webhookSecretHintShown", "Plaintext is shown once when you generate or regenerate.")
            : " " + t("workflow.webhookSecretHintGenerate", "Generate a secret here - it carries over when you publish.")}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-small font-medium text-[var(--text-primary)]">{t("workflow.sampleCurl", "Sample curl")}</span>
          <button
            type="button"
            onClick={() => copyText("curl", curl)}
            className="rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-2.5 py-1 text-small font-medium text-[var(--text-primary)]"
          >
            {copiedField === "curl" ? t("workflow.copied", "Copied") : t("workflow.copy", "Copy")}
          </button>
        </div>
        <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-all rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-3 py-2 font-mono text-[11px] leading-[1.45] text-[var(--text-secondary)]">
          {curl}
        </pre>
      </div>
    </div>
  );
}

/** Schedule / Webhook / Event control — same UI in trigger inspector (append definition) and agent inspector (new trigger node). */
export function WorkflowAddTriggerKindButton({
  resetKey,
  onPickKind,
  menuId = "wf-add-trigger-kind-menu",
}: {
  resetKey: string;
  onPickKind: (kind: TriggerPickerKind) => void;
  /** Distinct id when multiple instances could exist in the tree. */
  menuId?: string;
}) {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [resetKey]);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const el = wrapRef.current;
      if (el && !el.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (kind: TriggerPickerKind) => {
    onPickKind(kind);
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative w-full">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-center gap-2 rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)] px-3 py-2 text-small font-medium leading-[1.35] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        <Plus className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
        {t("workflow.addTrigger", "Add trigger")}
        <ChevronDown
          className={`ml-auto size-4 shrink-0 text-[var(--text-secondary)] transition-transform ${open ? "rotate-180" : ""}`}
          strokeWidth={2}
          aria-hidden
        />
      </button>
      {open ? (
        <div
          id={menuId}
          role="listbox"
          aria-label={t("workflow.trigger.typeAriaLabel", "Trigger type")}
          className={cn("absolute left-0 right-0 top-[calc(100%+4px)] z-50 overflow-hidden", MENU_SURFACE_CLASS)}
        >
          <WorkflowTriggerKindPickerGrid onPickKind={pick} />
        </div>
      ) : null}
    </div>
  );
}

/** Shared trigger definition rows: empty File upload/Schedule/Webhook/Event grid + editors. */
export function WorkflowTriggerDefinitionEditorBlocks({
  ownerId,
  definitions,
  onPatchDefinition,
  onRemoveDefinition,
}: {
  ownerId: string;
  definitions: TriggerDefinition[];
  onPatchDefinition: (definitionId: string, patch: TriggerDefinitionPatch) => void;
  onRemoveDefinition: (definitionId: string) => void;
}) {
  const { t } = useTranslation("common");
  const [scheduleDetailsCollapsedByDef, setScheduleDetailsCollapsedByDef] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setScheduleDetailsCollapsedByDef({});
  }, [ownerId]);

  useEffect(() => {
    setScheduleDetailsCollapsedByDef((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const d of definitions) {
        if (d.triggerAddKind === "schedule" && !workflowScheduleFullyConfigured(d) && next[d.id]) {
          delete next[d.id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [definitions]);

  const {
    webhookUrl,
    hasWebhookToken,
    webhookTokenRedacted,
    onGenerateWebhookSecret,
    generatingWebhookSecret,
  } = useContext(WorkflowApiInvokeContext);

  if (definitions.length === 0) {
    return null;
  }

  // No chrome of its own: both hosts (the trigger inspector's Trigger section
  // and the agent inspector's Triggers section) draw the section around it.
  return (
    <div className="flex w-full flex-col gap-2">
      {definitions.map((d) => {
        const scheduleRepeat = d.scheduleRepeat ?? "weekly";
        const scheduleCanCollapse =
          d.triggerAddKind === "schedule" ? workflowScheduleFullyConfigured(d) : false;
        const scheduleDetailsCollapsed = scheduleDetailsCollapsedByDef[d.id] ?? false;
        const scheduleDetailsOpen = !scheduleCanCollapse || !scheduleDetailsCollapsed;
        const timezoneSelectOptions = workflowTimezoneSelectOptionsForDef(d);
        return (
          <div key={d.id}>
            {!d.triggerAddKind ? (
              <div className="flex w-full flex-col gap-2 pt-2">
                <WorkflowTriggerKindPickerGrid
                  onPickKind={(kind) => {
                    onPatchDefinition(d.id, defaultsForTriggerKind(kind));
                  }}
                />
              </div>
            ) : d.triggerAddKind === "schedule" ? (
              <div className="w-full rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] px-[13px] py-[9px]">
                {scheduleCanCollapse ? (
                  <div className="flex w-full items-start gap-2">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border-[1.6px] border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-[1.6px]">
                      <AlarmClock className="size-[19.2px] text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <p
                        className="text-body font-medium text-[var(--text-primary)]"
                      >
                        {(d.title?.trim() ?? "").length > 0 ? d.title : t("workflow.schedule", "Schedule")}
                      </p>
                      <p
                        className="text-small font-medium leading-[1.25] text-[var(--text-muted)]"
                      >
                        {workflowHasScheduleConfig(d)
                          ? workflowFormatScheduleSummary(d)
                          : (d.subtitle?.trim() ?? "").length > 0
                            ? d.subtitle
                            : "\u00a0"}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-expanded={scheduleDetailsOpen}
                      aria-controls={`wf-schedule-details-${ownerId}-${d.id}`}
                      aria-label={
                        scheduleDetailsOpen
                          ? t("workflow.trigger.collapseScheduleDetails", "Collapse schedule details")
                          : t("workflow.trigger.expandScheduleDetails", "Expand schedule details")
                      }
                      onClick={() =>
                        setScheduleDetailsCollapsedByDef((prev) => ({
                          ...prev,
                          [d.id]: !((prev[d.id] ?? false)),
                        }))
                      }
                      className="flex h-8 w-8 shrink-0 items-center justify-center self-start rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                    >
                      {scheduleDetailsCollapsed ? (
                        <ChevronRight className="size-5" strokeWidth={2} aria-hidden />
                      ) : (
                        <ChevronDown className="size-5" strokeWidth={2} aria-hidden />
                      )}
                    </button>
                    <Tooltip label={t("workflow.trigger.remove.schedule", "Remove this schedule trigger from the node")}>
                      <button
                        type="button"
                        aria-label={t("workflow.trigger.remove.schedule", "Remove this schedule trigger from the node")}
                        onClick={() => onRemoveDefinition(d.id)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center self-start rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                      >
                        <X className="size-4" strokeWidth={2} aria-hidden />
                      </button>
                    </Tooltip>
                  </div>
                ) : (
                  <div className="flex w-full items-start gap-2">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border-[1.6px] border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-[1.6px]">
                      <AlarmClock className="size-[19.2px] text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <p
                        className="text-body font-medium text-[var(--text-primary)]"
                      >
                        {(d.title?.trim() ?? "").length > 0 ? d.title : t("workflow.schedule", "Schedule")}
                      </p>
                      <p
                        className="text-small font-medium leading-[1.25] text-[var(--text-muted)]"
                      >
                        {workflowHasScheduleConfig(d)
                          ? workflowFormatScheduleSummary(d)
                          : (d.subtitle?.trim() ?? "").length > 0
                            ? d.subtitle
                            : "\u00a0"}
                      </p>
                    </div>
                    <Tooltip label={t("workflow.trigger.remove.schedule", "Remove this schedule trigger from the node")}>
                      <button
                        type="button"
                        aria-label={t("workflow.trigger.remove.schedule", "Remove this schedule trigger from the node")}
                        onClick={() => onRemoveDefinition(d.id)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center self-start rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                      >
                        <X className="size-4" strokeWidth={2} aria-hidden />
                      </button>
                    </Tooltip>
                  </div>
                )}
                {scheduleDetailsOpen ? (
                  <div
                    id={`wf-schedule-details-${ownerId}-${d.id}`}
                    className="mt-3 flex w-full flex-col gap-3 border-t border-solid border-[var(--color-border-subtle)] pt-3"
                  >
                    <WorkflowScheduleTimeComboboxRow
                      nodeId={ownerId}
                      definitionId={d.id}
                      scheduleTimeLocal={d.scheduleTimeLocal}
                      onPatchDefinition={onPatchDefinition}
                    />
                    <div className="flex flex-col gap-1.5">
                      <p
                        className="text-small font-medium leading-[1.25] text-[var(--text-muted)]"
                      >
                        {t("workflow.repeat", "Repeat")}
                      </p>
                      <div className="flex w-full gap-1 rounded-[10px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] p-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            onPatchDefinition(d.id, {
                              scheduleRepeat: "weekly",
                              scheduleDayOfMonth: undefined,
                            })
                          }
                          className={`min-h-8 flex-1 rounded-[8px] px-2 text-small font-medium leading-tight transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                            scheduleRepeat === "weekly"
                              ? "bg-[var(--text-primary)] text-[var(--text-inverse)]"
                              : "text-[var(--text-muted)] hover:bg-[var(--bg-tertiary)]/60"
                          }`}
                        >
                          {t("workflow.weekly", "Weekly")}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onPatchDefinition(d.id, {
                              scheduleRepeat: "monthly",
                              scheduleWeekdays: undefined,
                              scheduleDayOfMonth: d.scheduleDayOfMonth ?? 1,
                            })
                          }
                          className={`min-h-8 flex-1 rounded-[8px] px-2 text-small font-medium leading-tight transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                            scheduleRepeat === "monthly"
                              ? "bg-[var(--text-primary)] text-[var(--text-inverse)]"
                              : "text-[var(--text-muted)] hover:bg-[var(--bg-tertiary)]/60"
                          }`}
                        >
                          {t("workflow.monthly", "Monthly")}
                        </button>
                      </div>
                    </div>
                    {scheduleRepeat === "weekly" ? (
                      <div className="flex flex-col gap-1.5">
                        <p
                          className="text-small font-medium leading-[1.25] text-[var(--text-muted)]"
                        >
                          {t("workflow.daysOfWeek", "Days of week")}
                        </p>
                        <div className="grid w-full grid-cols-7 gap-1">
                          {workflowWeekdayChips().map(({ day, label }) => {
                            const on = (d.scheduleWeekdays ?? []).includes(day);
                            return (
                              <button
                                key={day}
                                type="button"
                                aria-pressed={on}
                                onClick={() =>
                                  onPatchDefinition(d.id, {
                                    scheduleWeekdays: workflowToggleWeekday(d.scheduleWeekdays, day),
                                  })
                                }
                                className={`flex h-8 w-full min-w-0 items-center justify-center rounded-[8px] border border-solid px-0 text-[11px] font-medium tabular-nums leading-none transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                                  on
                                    ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverse)]"
                                    : "border-[var(--color-border-subtle)] bg-[var(--bg-primary)] text-[var(--text-muted)] hover:bg-[var(--bg-tertiary)]/50"
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <WorkflowScheduleDayOfMonthComboboxRow
                        nodeId={ownerId}
                        definitionId={d.id}
                        scheduleDayOfMonth={d.scheduleDayOfMonth}
                        onPatchDefinition={onPatchDefinition}
                      />
                    )}
                    <div className="flex flex-col gap-1.5">
                      <FieldLabel tone="muted" htmlFor={`wf-trigger-tz-${ownerId}-${d.id}`}>
                        {t("workflow.timeZone", "Time zone")}
                      </FieldLabel>
                      <Select
                        value={d.scheduleTimezone || ""}
                        onValueChange={(value) =>
                          onPatchDefinition(d.id, {
                            scheduleTimezone: value === "" ? undefined : value,
                          })
                        }
                      >
                        <SelectTrigger
                          id={`wf-trigger-tz-${ownerId}-${d.id}`}
                          aria-label={t("workflow.timeZone", "Time zone")}
                          className="w-full"
                        >
                          <SelectValue placeholder={t("workflow.selectTimeZone", "Select time zone")} />
                        </SelectTrigger>
                        <SelectContent>
                          {timezoneSelectOptions.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {timeZoneLabel(option.value)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : d.triggerAddKind === "webhook" ? (
              <div className="flex w-full flex-col gap-3 pt-1">
                <WorkflowWebhookLyzrPanel
                  webhookUrl={webhookUrl}
                  hasWebhookToken={hasWebhookToken}
                  webhookTokenRedacted={webhookTokenRedacted}
                  onGenerateSecret={onGenerateWebhookSecret ?? undefined}
                  generatingSecret={generatingWebhookSecret}
                  onRemove={() => onRemoveDefinition(d.id)}
                />
              </div>
            ) : d.triggerAddKind === "file_upload" ? (
              <div className="relative flex w-full flex-col overflow-hidden rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)]">
                <Tooltip label={t("workflow.trigger.remove.fileUpload", "Remove this file upload trigger from the node")}>
                  <button
                    type="button"
                    aria-label={t("workflow.trigger.remove.fileUpload", "Remove this file upload trigger from the node")}
                    onClick={() => onRemoveDefinition(d.id)}
                    className="absolute right-2 top-2 z-10 flex size-8 items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                  >
                    <X className="size-4" strokeWidth={2} aria-hidden />
                  </button>
                </Tooltip>
                <div className="flex w-full min-w-0 items-center gap-2 py-[9px] pl-[13px] pr-[52px]">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border-[1.6px] border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-[1.6px]">
                    <Upload className="size-[19.2px] text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-0">
                    <p
                      className="min-w-0 truncate text-body font-medium text-[var(--text-primary)]"
                    >
                      {(d.title?.trim() ?? "").length > 0 ? d.title : t("workflow.fileUpload", "File Upload")}
                    </p>
                    <p
                      className="min-w-0 truncate text-small font-medium leading-[1.25] text-[var(--text-muted)]"
                    >
                      {t("workflow.fileUploadRunDesc", "Upload a file when you Run - contents become the run input")}
                    </p>
                  </div>
                </div>
              </div>
            ) : d.triggerAddKind === "manual" ? (
              <div className="relative flex w-full flex-col overflow-hidden rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)]">
                <Tooltip label={t("workflow.trigger.remove.manual", "Remove this manual trigger from the node")}>
                  <button
                    type="button"
                    aria-label={t("workflow.trigger.remove.manual", "Remove this manual trigger from the node")}
                    onClick={() => onRemoveDefinition(d.id)}
                    className="absolute right-2 top-2 z-10 flex size-8 items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                  >
                    <X className="size-4" strokeWidth={2} aria-hidden />
                  </button>
                </Tooltip>
                <div className="flex w-full min-w-0 items-center gap-2 py-[9px] pl-[13px] pr-[52px]">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border-[1.6px] border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-[1.6px]">
                    <Play className="size-[19.2px] text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-0">
                    <p
                      className="min-w-0 truncate text-body font-medium text-[var(--text-primary)]"
                    >
                      {(d.title?.trim() ?? "").length > 0 ? d.title : t("workflow.manual", "Manual")}
                    </p>
                    <p
                      className="min-w-0 truncate text-small font-medium leading-[1.25] text-[var(--text-muted)]"
                    >
                      {t("workflow.manualRunDesc", "Start this workflow yourself from Run mode")}
                    </p>
                  </div>
                </div>
              </div>
            ) : d.triggerAddKind === "event" ? (
              <div className="relative flex w-full flex-col gap-2 overflow-hidden rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] px-[13px] py-[9px]">
                <Tooltip label={t("workflow.trigger.remove.event", "Remove this event trigger from the node")}>
                  <button
                    type="button"
                    aria-label={t("workflow.trigger.remove.event", "Remove this event trigger from the node")}
                    onClick={() => onRemoveDefinition(d.id)}
                    className="absolute right-2 top-2 z-10 flex size-8 items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                  >
                    <X className="size-4" strokeWidth={2} aria-hidden />
                  </button>
                </Tooltip>
                {/* Clears the corner X like the manual and file-upload headers; the fields below span the card. */}
                <div className="flex w-full min-w-0 items-center gap-2 pr-[39px]">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border-[1.6px] border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-[1.6px]">
                    <Radio className="size-[19.2px] text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-0">
                    <p
                      className="min-w-0 truncate text-body font-medium text-[var(--text-primary)]"
                    >
                      {(d.title?.trim() ?? "").length > 0 ? d.title : t("workflow.event", "Event")}
                    </p>
                  </div>
                </div>
                <Field labelTone="muted" label={t("workflow.provider", "Provider")} className="w-full">
                  {(control) => (
                    <Select
                      value={d.eventProvider?.trim() || "github"}
                      onValueChange={(value) =>
                        onPatchDefinition(d.id, {
                          eventProvider: value,
                          eventName: value === "github" ? d.eventName?.trim() || "issue_opened" : d.eventName,
                        })
                      }
                    >
                      <SelectTrigger {...control}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="github">GitHub</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </Field>
                <Field labelTone="muted" label={t("workflow.event", "Event")} className="w-full">
                  {(control) => (
                    <Select
                      value={d.eventName?.trim() || "issue_opened"}
                      onValueChange={(value) => onPatchDefinition(d.id, { eventName: value })}
                    >
                      <SelectTrigger {...control}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="issue_opened">{t("workflow.trigger.issueOpened", "Issue opened")}</SelectItem>
                        <SelectItem value="pull_request_opened">
                          {t("workflow.trigger.pullRequestOpened", "Pull request opened")}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </Field>
                <Field
                  labelTone="muted"
                  label={t("workflow.repoFilterOptional", "Repository filter (optional)")}
                  className="w-full"
                >
                  <input
                    type="text"
                    value={d.eventRepoFilter ?? ""}
                    placeholder="owner/repo"
                    onChange={(e) => onPatchDefinition(d.id, { eventRepoFilter: e.target.value })}
                    className="h-9 w-full rounded-[8px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-3 text-small text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                  />
                </Field>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** Trigger inspector: File upload / Schedule / Webhook / Event in a 2×2 grid. */
const TRIGGER_INSPECTOR_SECTIONS = ["trigger", "connected", "others", "file", "run"] as const;

export function WorkflowTriggerInspectorPanel({
  triggers,
  selectedTriggerId,
  selectedDefinitionId,
  onSelectTrigger,
  onAddDefinition,
  onRemoveTriggerEntry,
  onPatchNode,
  onPatchDefinition,
  edges,
  agents,
  agentPickerOptions,
  onFocusConnectedNode,
  runStep = null,
  nodeLabels,
}: {
  triggers: CanvasTrigger[];
  selectedTriggerId: string;
  selectedDefinitionId: string;
  onSelectTrigger: (id: string) => void;
  /** Appends a new trigger definition of the given kind on the selected canvas node. */
  onAddDefinition: (kind: TriggerPickerKind) => void;
  /** Removes this trigger definition from the node (clears it if it is the only definition). */
  onRemoveTriggerEntry: (nodeId: string, definitionId: string) => void;
  onPatchNode: (patch: CanvasTriggerNodePatch) => void;
  onPatchDefinition: (definitionId: string, patch: TriggerDefinitionPatch) => void;
  edges: WorkflowEdge[];
  agents: CanvasAgent[];
  /** Library + tool-agent picker options — resolves connected-agent rows to real icons/colors. */
  agentPickerOptions?: WorkflowLibraryAgentOption[];
  onFocusConnectedNode: (kind: CanvasNodeKind, id: string) => void;
  /** Engine step for the selected trigger — input/output from the active run. */
  runStep?: RunStepDetail | null;
  nodeLabels?: Record<string, string>;
}) {
  const { t } = useTranslation("common");
  const node = triggers.find((tr) => tr.id === selectedTriggerId) ?? null;
  const otherTriggers = triggers.filter((tr) => tr.id !== selectedTriggerId);
  const hasConfiguredTriggerKind = node?.definitions.some((x) => x.triggerAddKind) ?? false;

  const hasFileUpload =
    node?.definitions.some(
      (d) => d.triggerAddKind === "file_upload",
    ) ?? false;
  const fileRecord = (() => {
    if (!runStep) return null;
    const raw = runStep.outputData ?? runStep.inputData;
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  })();

  const connectedRows = useMemo(() => {
    if (!node) return [];
    const seen = new Set<string>();
    const rows: {
      key: string;
      kind: CanvasNodeKind;
      id: string;
      title: string;
      subtitle: string;
      Icon: typeof Bot;
      iconClassName: string;
      iconColor?: string;
      providerIconSlug?: string;
    }[] = [];
    for (const e of edges) {
      if (e.fromKind !== "trigger" || e.fromId !== node.id) continue;
      const nk = workflowNodeKey(e.toKind, e.toId);
      if (seen.has(nk)) continue;
      seen.add(nk);
      if (e.toKind === "agent") {
        const a = agents.find((x) => x.id === e.toId);
        if (!a) continue;
        const linked = a.assigned === true && a.libraryName != null && a.libraryName.length > 0;
        const visual = workflowAgentVisualByLabel(agentPickerOptions ?? [], a.libraryName, linked);
        rows.push({
          key: nk,
          kind: "agent",
          id: a.id,
          title: workflowAgentNodeTitle(a),
          subtitle: t("workflow.agentLabel", "Agent"),
          Icon: visual.Icon,
          iconClassName: visual.className,
          iconColor: visual.color,
          providerIconSlug: visual.providerIconSlug,
        });
      } else {
        const t2 = triggers.find((x) => x.id === e.toId);
        if (!t2) continue;
        rows.push({
          key: nk,
          kind: "trigger",
          id: t2.id,
          title: workflowTriggerPrimaryLabel(t2),
          subtitle: t("workflow.triggerLabel", "Trigger"),
          Icon: Zap,
          iconClassName: "",
        });
      }
    }
    return rows;
  }, [node, edges, agents, triggers, agentPickerOptions, t]);

  if (node == null) return null;

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden" aria-label={t("workflow.configureTrigger", "Configure Trigger")}>
      <OverlayScrollArea viewportClassName="flex flex-col">

        <PanelSections
          panel="node-trigger"
          order={TRIGGER_INSPECTOR_SECTIONS}
          sections={{
            trigger: (
              <PanelSection
                variant="label"
                label={t("workflow.trigger", "Trigger")}
                trailing={hasFileUpload ? <RunFilePreviewButton input={fileRecord} /> : null}
              >
                <div className="flex w-full items-start gap-2">
                  <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-px">
                    <Zap className="size-[19px] shrink-0" {...WORKFLOW_ZAP_SOLID} aria-hidden />
                  </div>
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-0.5">
                    <label className="sr-only" htmlFor={`wf-trigger-title-${node.id}`}>
                      {t("workflow.trigger.titleLabel", "Trigger title")}
                    </label>
                    <input
                      id={`wf-trigger-title-${node.id}`}
                      type="text"
                      value={node.title ?? ""}
                      onChange={(e) =>
                        onPatchNode({ title: e.target.value.trim() === "" ? undefined : e.target.value })
                      }
                      placeholder={
                        !node.definitions.some((d) => d.triggerAddKind)
                          ? t("workflow.triggerTitle", "Trigger Title")
                          : workflowTriggerNodePrimaryLabel({ ...node, title: undefined })
                      }
                      className={`block w-full min-h-0 min-w-0 truncate rounded-[8px] border border-solid border-transparent bg-transparent px-1 py-0 ${WORKFLOW_SIDEBAR_HEADING_TITLE_CLASS} hover:border-[var(--color-border-subtle)] focus:border-[var(--color-border-subtle)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                        !node.definitions.some((d) => d.triggerAddKind) && (node.title?.trim() ?? "") === ""
                          ? "text-[var(--text-disabled)] placeholder:text-[var(--text-disabled)]"
                          : "text-[var(--text-secondary)] placeholder:text-[var(--text-disabled)]"
                      }`}
                    />
                    {node.definitions.some((d) => d.triggerAddKind) ? (
                      <>
                        <label className="sr-only" htmlFor={`wf-trigger-subtitle-${node.id}`}>
                          {t("workflow.trigger.detailLabel", "Trigger detail")}
                        </label>
                        <input
                          id={`wf-trigger-subtitle-${node.id}`}
                          type="text"
                          value={node.subtitle ?? ""}
                          onChange={(e) =>
                            onPatchNode({
                              subtitle: e.target.value.trim() === "" ? undefined : e.target.value,
                            })
                          }
                          placeholder={t("workflow.subtitleOptional", "Subtitle - optional")}
                          className={`block w-full min-h-0 min-w-0 truncate rounded-[8px] border border-solid border-transparent bg-transparent px-1 py-0 ${WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS} text-[var(--text-muted)] placeholder:text-[var(--text-disabled)] hover:border-[var(--color-border-subtle)] focus:border-[var(--color-border-subtle)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]`}
                        />
                      </>
                    ) : null}
                  </div>
                  {hasConfiguredTriggerKind ? (
                    <div
                      className="mt-0.5 flex shrink-0 items-center gap-1 self-start"
                      aria-label={t("workflow.trigger.statusAriaLabel", "Trigger status")}
                    >
                      <span className="size-1.5 shrink-0 rounded-full bg-[var(--accent-green)]" aria-hidden />
                      <span
                        className="text-small font-medium leading-[1.25] text-[var(--accent-green)]"
                      >
                        {t("workflow.active", "Active")}
                      </span>
                    </div>
                  ) : null}
                </div>

                <WorkflowTriggerDefinitionEditorBlocks
                  ownerId={node.id}
                  definitions={node.definitions}
                  onPatchDefinition={onPatchDefinition}
                  onRemoveDefinition={(definitionId) => onRemoveTriggerEntry(node.id, definitionId)}
                />

                {node.definitions.some((d) => d.triggerAddKind) ? (
                  <div className="flex w-full flex-col items-center pt-1">
                    <WorkflowAddTriggerKindButton
                      resetKey={`${selectedTriggerId}-${selectedDefinitionId}`}
                      onPickKind={onAddDefinition}
                    />
                  </div>
                ) : null}
              </PanelSection>
            ),

            connected: (
              <PanelSection
                variant="label"
                label={t("workflow.connectedNodes", "Connected nodes")}
                trailing={
                  connectedRows.length > 0 ? (
                    <p
                      className="shrink-0 text-caption font-medium leading-[1.25] text-[var(--text-disabled)]"
                    >
                      {t("workflow.clickToFocus", "Click to focus on canvas")}
                    </p>
                  ) : null
                }
              >
                {connectedRows.length === 0 ? (
                  <p
                    className="mt-1 text-small font-medium leading-[1.35] text-[var(--text-disabled)]"
                  >
                    {t("workflow.nothingConnected", "Nothing connected yet. Drag from this trigger’s output to another node’s input, or from this input to a parent’s output.")}
                  </p>
                ) : (
                  <ul className="mt-1 flex list-none flex-col gap-0 p-0" role="list">
                    {connectedRows.map((row) => {
                      const RowIcon = row.Icon;
                      const zapSolid = RowIcon === Zap;
                      return (
                        <li key={row.key}>
                          <button
                            type="button"
                            onClick={() => onFocusConnectedNode(row.kind, row.id)}
                            className="flex w-full items-center justify-between gap-2 rounded-[10px] p-2 text-left transition-colors hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-[11px]">
                              <div className={`size-9 rounded-[14px] ${WORKFLOW_AGENT_ICON_BADGE_CLASS}`}>
                                {row.providerIconSlug ? (
                                  <ProviderIcon slug={row.providerIconSlug} size={18} className="shrink-0" />
                                ) : (
                                  <RowIcon
                                    className={`size-[18px] shrink-0 ${row.iconClassName}`}
                                    style={!zapSolid && row.iconColor ? { color: row.iconColor } : undefined}
                                    {...(zapSolid ? WORKFLOW_ZAP_SOLID : { strokeWidth: 2 })}
                                    aria-hidden
                                  />
                                )}
                              </div>
                              <span className="flex min-w-0 flex-col">
                                <span
                                  className="truncate text-body font-medium text-[var(--text-primary)]"
                                >
                                  {row.title}
                                </span>
                                <span
                                  className="text-small font-medium leading-[1.25] text-[var(--text-muted)]"
                                >
                                  {row.subtitle}
                                </span>
                              </span>
                            </div>
                            <ChevronRight className="size-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </PanelSection>
            ),

            others:
              otherTriggers.length > 0 ? (
                <PanelSection
                  variant="label"
                  label={t("workflow.otherTriggers", "Other triggers")}
                  gapClassName="gap-2"
                >
                  {otherTriggers.map((tr) => (
                    <WorkflowOtherTriggerRow key={tr.id} trigger={tr} onSelect={() => onSelectTrigger(tr.id)} />
                  ))}
                </PanelSection>
              ) : null,

            file:
              hasFileUpload && fileRecord ? (
                <PanelSection variant="label" label={t("workflow.uploadedFile", "Uploaded file")}>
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
