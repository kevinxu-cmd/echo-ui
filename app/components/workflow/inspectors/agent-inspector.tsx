/**
 * Linked-agent inspector for the workflow editor panel host — the configuration
 * surface for an agent node that has a library/tool-agent playbook selected
 * (task input, output format, embedded triggers, then the read-only-ish
 * reference blocks — per-node tool toggles and parent nodes — at the bottom). The
 * host owns the panel width, border, radius, and back header; this component is
 * the body. Shared helpers/constants stay in `canvas.tsx` and are imported here.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeftRight, ArrowUpRight, ChevronRight, Lock, Pencil, Zap } from "lucide-react";
import { Popover, PopoverAnchor, PopoverContent } from "~/components/ui/molecules/popover";
import { cn } from "~/utils/cn";
import { ProviderIcon } from "~/components/icons/provider-icon";
import { PanelSection, PanelSections } from "~/components/ui/organisms/detail-panel";
import { shortActionName } from "~/components/workflow/palette-model";
import type {
  CanvasAgent,
  CanvasTrigger,
  TriggerDefinitionPatch,
  WorkflowEdge,
  WorkflowLibraryAgentOption,
} from "~/components/workflow/canvas-model";
import type { ToolAgent } from "~/lib/workflows.mappers";
import type { RunStepDetail } from "~/lib/workflows.mappers";
import { agentInputRequired } from "~/components/workflow/canvas-model";
import { agentInputFieldState } from "~/components/workflow/inspectors/agent-input-requirement";
import { AgentVariablesSection, RequiredInfoSection } from "~/components/workflow/inspectors/agent-variables-section";
import { WorkflowFieldCard } from "~/components/workflow/field-card";
import { WorkflowInspectorRunIO } from "~/components/workflow/inspectors/run-io";
import type { AgentOverridesPatch } from "~/components/workflow/use-workflow-graph-actions";
import { WorkflowTriggerDefinitionEditorBlocks } from "~/components/workflow/inspectors/trigger-inspector";
import {
  WorkflowAgentPickerOptions,
  WORKFLOW_AGENT_ICON_BADGE_CLASS,
  WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS,
  WORKFLOW_SIDEBAR_HEADING_TITLE_CLASS,
  WORKFLOW_ZAP_SOLID,
  workflowAgentLibraryIconClass,
  workflowAgentVisualByLabel,
  workflowLibraryAgentOptionByLabel,
  workflowTriggerPrimaryLabel,
  workflowTriggerSecondaryLabel,
} from "~/components/workflow/canvas";
import { Switch } from "~/components/ui/atoms/switch";
import { agentEditHref } from "~/utils/run-edit-links";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { OverlayScrollArea } from "~/components/ui/atoms/overlay-scroll-area";
import { Input } from "~/components/ui/atoms/input";

const AGENT_INSPECTOR_SECTIONS = ["agent", "input", "routes", "variables", "requiredInfo", "outputFormat", "triggers", "tools", "parents", "run"] as const;

const AGENT_CARD_ICON_BUTTON_CLASS =
  "inline-flex size-7 items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";
/**
 * Open/edit icons take no room until the card is hovered or holds focus. Collapsed to zero width
 * rather than `hidden`, so Tab and screen readers still reach them.
 */
const AGENT_CARD_REVEAL_CLASS =
  "h-7 w-0 overflow-hidden opacity-0 group-hover/agent-card:w-7 group-hover/agent-card:opacity-100 group-focus-within/agent-card:w-7 group-focus-within/agent-card:opacity-100";

const HOVER_OPEN_DELAY_MS = 80;
const HOVER_CLOSE_DELAY_MS = 200;

/**
 * Hover-intent for the swap picker: hovering the swap icon opens it, and it stays
 * open while the pointer is anywhere on the card or the list (so the user can
 * travel down and scroll). A click or keyboard press also opens it, and then moves
 * focus into the list, which a hover must not do.
 */
function useHoverPicker() {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const openedByHover = useRef(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const clear = () => window.clearTimeout(timer.current);
  useEffect(() => clear, []);
  return {
    open,
    setOpen: (next: boolean) => {
      clear();
      setOpen(next);
    },
    anchorRef,
    buttonRef,
    hoverOpen: () => {
      clear();
      if (open) return;
      timer.current = window.setTimeout(() => {
        openedByHover.current = true;
        setOpen(true);
      }, HOVER_OPEN_DELAY_MS);
    },
    clickOpen: () => {
      clear();
      if (open) return;
      openedByHover.current = false;
      setOpen(true);
    },
    cancelClose: () => {
      if (open) clear();
    },
    scheduleClose: () => {
      clear();
      // A click-opened picker is the keyboard path; only Escape, a pick, or an outside click closes it.
      if (!openedByHover.current) return;
      timer.current = window.setTimeout(() => setOpen(false), HOVER_CLOSE_DELAY_MS);
    },
    onOpenAutoFocus: (e: Event) => {
      if (openedByHover.current) e.preventDefault();
    },
    onCloseAutoFocus: (e: Event) => {
      e.preventDefault();
      if (!openedByHover.current) buttonRef.current?.focus();
    },
    // The card is the anchor, not the trigger, so Radix would count a click on it as "outside".
    onInteractOutside: (e: Event) => {
      if (anchorRef.current?.contains(e.target as Node)) e.preventDefault();
    },
  };
}

/** Figma `4287:112438` — agent linked from library (e.g. Reconciliation) */
export function WorkflowAgentLinkedInspectorPanel({
  libraryName,
  libraryOptions,
  integrationOptions,
  toolAgent,
  promptOverride,
  nodeInput,
  outputFormat,
  enabledToolIds,
  variables,
  requiredInfo,
  connectedProviders,
  onPatchOverrides,
  agentId,
  edges,
  triggers,
  agents,
  onPatchEmbeddedTriggerDefinition,
  onRemoveEmbeddedTriggerDefinition,
  onAssignFromLibrary,
  runStep = null,
  nodeLabels,
  condition = false,
  onPatchEdgeLabel,
}: {
  libraryName: string;
  libraryOptions: WorkflowLibraryAgentOption[];
  /** Tool agents resolved to picker options — the "Integrations" group. */
  integrationOptions: WorkflowLibraryAgentOption[];
  /** Set when this node is bound to a tool agent — drives the per-node tool toggles. */
  toolAgent: ToolAgent | null;
  /** Node-level system prompt override (`prompt_override`). */
  promptOverride?: string;
  /** Node-level user-message template (`input`). */
  nodeInput?: string;
  /** Node-level output shaping (`output_format`). */
  outputFormat?: string;
  /** Tool ids explicitly enabled for this node — default empty = everything off. */
  enabledToolIds?: string[];
  variables?: string[];
  requiredInfo?: string[];
  /** Provider slugs the org has connected (Connections page) — powers the "Not connected" hint. */
  connectedProviders?: ReadonlySet<string> | null;
  onPatchOverrides: (patch: AgentOverridesPatch) => void;
  agentId: string;
  edges: WorkflowEdge[];
  triggers: CanvasTrigger[];
  agents: CanvasAgent[];
  onPatchEmbeddedTriggerDefinition: (definitionId: string, patch: TriggerDefinitionPatch) => void;
  onRemoveEmbeddedTriggerDefinition: (definitionId: string) => void;
  /** Switch this node to another library agent (same as assign flow). */
  onAssignFromLibrary: (option: WorkflowLibraryAgentOption) => void;
  /** Engine step for this node — input/output from the active run. */
  runStep?: RunStepDetail | null;
  nodeLabels?: Record<string, string>;
  condition?: boolean;
  onPatchEdgeLabel?: (edgeId: string, label: string) => void;
}) {
  const { t } = useTranslation("common");
  const { detail, description, Icon: LibraryIcon, iconColor: libraryIconColor, providerIconSlug } =
    workflowLibraryAgentOptionByLabel([...libraryOptions, ...integrationOptions], libraryName);
  // Canvas no longer edits system prompts — templates keep their seeded persona;
  // authors write the task in Input. Clear any leftover prompt_override so it
  // cannot apply invisibly.
  const promptOverrideTrimmed = promptOverride?.trim() ?? "";
  useEffect(() => {
    if (!promptOverrideTrimmed) return;
    onPatchOverrides({ promptOverride: "" });
  }, [agentId, onPatchOverrides, promptOverrideTrimmed]);
  const swap = useHoverPicker();

  const isLatePaymentContact = libraryName === "Late Payment Contact";
  const agent = agents.find((a) => a.id === agentId);
  const libraryAgentId = agent?.agentId;
  // Tool agents too: the Agent Library's Tool tab opens them on the same page, and Edit there
  // offers a draft copy to anyone who does not own the agent, as it does for every agent.
  const agentLinks = libraryAgentId
    ? { open: `/agent-library/${encodeURIComponent(libraryAgentId)}`, edit: agentEditHref(libraryAgentId) }
    : null;
  const embeddedDefs = agent?.definitions ?? [];
  const embeddedDefsConfigured = embeddedDefs.filter(
    (d) => d.triggerAddKind === "schedule" || d.triggerAddKind === "api",
  );
  const showEmbeddedTriggerEditor = embeddedDefsConfigured.length > 0;
  const upstreamEdges = edges.filter((e) => e.toKind === "agent" && e.toId === agentId);
  // Same rule the preflight and Draft Run gate on, so the panel cannot promise
  // something the run then refuses.
  const agentInputField = agentInputFieldState({
    required: !condition && agentInputRequired(edges, agentId),
    value: nodeInput,
    isToolAgent: toolAgent != null,
  });
  const inputField = condition
    ? { ...agentInputField, placeholder: "workflow.condition.placeholder", hint: "workflow.condition.hint" }
    : agentInputField;
  const inputHintId = `workflow-agent-input-hint-${agentId}`;
  const inputLabel = condition
    ? t("workflow.condition.instruction", "Instruction")
    : toolAgent != null
      ? t("workflow.input", "Input")
      : t("workflow.inputUserMessage", "Input (user message)");
  const routeEdges = condition ? edges.filter((e) => e.fromKind === "agent" && e.fromId === agentId) : [];
  const routeLabelCounts = new Map<string, number>();
  for (const e of routeEdges) {
    const key = e.label?.trim().toLowerCase() ?? "";
    routeLabelCounts.set(key, (routeLabelCounts.get(key) ?? 0) + 1);
  }
  const outputFormatLabel = t("workflow.outputFormat", "Output Format");

  return (
    <div
      className="flex h-full min-h-0 w-full flex-col overflow-hidden"
      aria-label={`Agent - ${libraryName}`}
    >
      <OverlayScrollArea viewportClassName="flex flex-col">
        <PanelSections
          panel="node-agent"
          order={AGENT_INSPECTOR_SECTIONS}
          sections={{
            // Figma 4287:112446 - same header for every library agent. The card shows `detail` (a tool
            // agent's real description) and falls back to the short `description`.
            agent: (
              <PanelSection variant="label" label={t("workflow.agentLabel", "Agent")}>
                <Popover open={swap.open} onOpenChange={swap.setOpen}>
                  <PopoverAnchor asChild>
                    {/* The card body is inert; its icons open, edit, or swap (hovering swap opens the picker). */}
                    <div
                      ref={swap.anchorRef}
                      onPointerEnter={swap.cancelClose}
                      onPointerLeave={swap.scheduleClose}
                      className="group/agent-card flex w-full min-w-0 items-start gap-2.5"
                    >
                      <div className={`size-9 rounded-[10px] ${WORKFLOW_AGENT_ICON_BADGE_CLASS}`}>
                        {providerIconSlug ? (
                          <ProviderIcon slug={providerIconSlug} size={18} className="shrink-0" />
                        ) : (
                          <LibraryIcon
                            className={`size-[18px] shrink-0 ${workflowAgentLibraryIconClass(libraryName, true)}`}
                            style={libraryIconColor ? { color: libraryIconColor } : undefined}
                            strokeWidth={2}
                            aria-hidden
                          />
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        {/* Controls live in the name row only, so revealing them never reflows the description. */}
                        <div className="flex min-w-0 items-center gap-1">
                          <p className={`${WORKFLOW_SIDEBAR_HEADING_TITLE_CLASS} min-w-0 truncate text-[var(--text-primary)]`}>{libraryName}</p>
                          {/* -my keeps the 28px buttons on the 24px name line. */}
                          <div className="-my-0.5 ml-auto flex shrink-0 items-center">
                            {agentLinks ? (
                              // New tabs, so leaving to look at or edit the agent never strands unsaved canvas work.
                              <>
                                <Tooltip label={t("workflow.agent.open", "Open agent")}>
                                  <a
                                    href={agentLinks.open}
                                    target="_blank"
                                    rel="noreferrer"
                                    aria-label={t("workflow.agent.openInNewTab", "Open {{name}} in a new tab", { name: libraryName })}
                                    className={cn(AGENT_CARD_ICON_BUTTON_CLASS, AGENT_CARD_REVEAL_CLASS)}
                                  >
                                    <ArrowUpRight className="size-4" strokeWidth={2} aria-hidden />
                                  </a>
                                </Tooltip>
                                <Tooltip label={t("workflow.agent.edit", "Edit agent")}>
                                  <a
                                    href={agentLinks.edit}
                                    target="_blank"
                                    rel="noreferrer"
                                    aria-label={t("workflow.agent.editInNewTab", "Edit {{name}} in a new tab", { name: libraryName })}
                                    className={cn(AGENT_CARD_ICON_BUTTON_CLASS, AGENT_CARD_REVEAL_CLASS)}
                                  >
                                    <Pencil className="size-3.5" strokeWidth={2} aria-hidden />
                                  </a>
                                </Tooltip>
                              </>
                            ) : null}
                            <button
                              ref={swap.buttonRef}
                              type="button"
                              aria-expanded={swap.open}
                              aria-haspopup="listbox"
                              aria-label={t("workflow.agent.chooseAnother", "Library agent: {{name}}. Choose another agent.", { name: libraryName })}
                              onPointerEnter={swap.hoverOpen}
                              onClick={swap.clickOpen}
                              className={`${AGENT_CARD_ICON_BUTTON_CLASS} aria-expanded:bg-[var(--bg-tertiary)] aria-expanded:text-[var(--text-primary)]`}
                            >
                              <ArrowLeftRight className="size-4" strokeWidth={2} aria-hidden />
                            </button>
                          </div>
                        </div>
                        <p className={`${WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS} line-clamp-2 text-[var(--text-muted)]`}>{detail || description}</p>
                      </div>
                    </div>
                  </PopoverAnchor>
                  <PopoverContent
                    align="end"
                    sideOffset={4}
                    onPointerEnter={swap.cancelClose}
                    onPointerLeave={swap.scheduleClose}
                    onOpenAutoFocus={swap.onOpenAutoFocus}
                    onCloseAutoFocus={swap.onCloseAutoFocus}
                    onInteractOutside={swap.onInteractOutside}
                    className="w-[var(--radix-popover-trigger-width)] overflow-hidden p-0"
                  >
                    <OverlayScrollArea
                      className="max-h-72 flex-none"
                      viewportClassName="p-1"
                      role="listbox"
                      aria-label={t("workflow.libraryAgents", "Library agents")}
                    >
                      <WorkflowAgentPickerOptions
                        libraryOptions={libraryOptions}
                        integrationOptions={integrationOptions}
                        selectedLabel={libraryName}
                        onPick={(opt) => {
                          onAssignFromLibrary(opt);
                          swap.setOpen(false);
                        }}
                      />
                    </OverlayScrollArea>
                  </PopoverContent>
                </Popover>
              </PanelSection>
            ),

            // Task / user turn — tool-agent templates keep their seeded system prompt;
            // authors write the task here. Checkpoint reviews the reply.
            input: (
              <PanelSection
                variant="label"
                label={inputLabel}
                labelFor={`workflow-agent-input-${agentId}`}
                adornment={
                  <span
                    className="inline-flex items-center rounded-md shadow-elevation-0 px-[8px] py-[4px] text-caption font-semibold leading-none"
                    style={
                      inputField.required
                        ? {
                            color: "var(--accent-red)",
                            backgroundColor: "color-mix(in srgb, var(--accent-red) 10%, transparent)",
                          }
                        : { color: "var(--text-disabled)", backgroundColor: "var(--bg-tertiary)" }
                    }
                  >
                    {t(inputField.badge)}
                  </span>
                }
              >
                <WorkflowFieldCard
                  header={false}
                  id={`workflow-agent-input-${agentId}`}
                  label={inputLabel}
                  value={nodeInput ?? ""}
                  onChange={(input) => onPatchOverrides({ input })}
                  placeholder={t(inputField.placeholder)}
                  minRows={8}
                  maxRows={20}
                  context={libraryName}
                  required={inputField.required}
                  invalid={inputField.invalid}
                  describedBy={inputHintId}
                >
                  <p
                    id={inputHintId}
                    className="text-[11px] font-medium leading-[1.35]"
                    style={{
                      color:
                        inputField.hintTone === "error" ? "var(--accent-red)" : "var(--text-disabled)",
                    }}
                  >
                    {t(inputField.hint)}
                  </p>
                </WorkflowFieldCard>
              </PanelSection>
            ),

            routes: condition ? (
              <PanelSection variant="label" label={t("workflow.condition.routes", "Routes")}>
                {routeEdges.length === 0 ? (
                  <p className="text-small font-medium leading-[1.35] text-[var(--text-disabled)]">
                    {t("workflow.condition.noRoutes", "Connect this step to the steps that could come next, then give each route a short name.")}
                  </p>
                ) : (
                  <ul className="m-0 flex w-full list-none flex-col gap-2 p-0">
                    {routeEdges.map((e) => {
                      const label = e.label ?? "";
                      const trimmed = label.trim();
                      const invalid = trimmed.length === 0 || (routeLabelCounts.get(trimmed.toLowerCase()) ?? 0) > 1;
                      const target = nodeLabels?.[e.toId] ?? e.toId;
                      return (
                        <li key={e.id} className="flex flex-col gap-1">
                          <label
                            htmlFor={`workflow-condition-route-${e.id}`}
                            className="text-[11px] font-medium leading-[1.3] text-[var(--text-muted)]"
                          >
                            {t("workflow.condition.routeTo", "Route to {{target}}", { target })}
                          </label>
                          <Input
                            id={`workflow-condition-route-${e.id}`}
                            size="sm"
                            value={label}
                            invalid={invalid}
                            placeholder={t("workflow.condition.labelPlaceholder", "Name, e.g. invoice")}
                            onChange={(event) => onPatchEdgeLabel?.(e.id, event.target.value)}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </PanelSection>
            ) : null,

            variables: condition ? null : (
              <AgentVariablesSection variables={variables ?? []} onChange={(next) => onPatchOverrides({ variables: next })} />
            ),

            requiredInfo: condition ? null : (
              <RequiredInfoSection items={requiredInfo ?? []} onChange={(next) => onPatchOverrides({ requiredInfo: next })} />
            ),

            // Figma 4287:112455 — Output Format (v2 §5: node-level `output_format`)
            outputFormat: condition ? null : (
              <PanelSection
                variant="label"
                label={outputFormatLabel}
                labelFor={`workflow-output-format-${agentId}`}
              >
                <WorkflowFieldCard
                  header={false}
                  id={`workflow-output-format-${agentId}`}
                  label={outputFormatLabel}
                  value={outputFormat ?? ""}
                  onChange={(next) => onPatchOverrides({ outputFormat: next })}
                  placeholder={t("workflow.outputFormatPlaceholder", "e.g. 3 bullet points, markdown")}
                  minRows={5}
                  maxRows={12}
                  context={libraryName}
                />
              </PanelSection>
            ),

            triggers: !condition && showEmbeddedTriggerEditor ? (
              <PanelSection variant="label" label={t("workflow.triggers", "Triggers")}>
                <WorkflowTriggerDefinitionEditorBlocks
                  ownerId={agentId}
                  definitions={embeddedDefsConfigured}
                  onPatchDefinition={onPatchEmbeddedTriggerDefinition}
                  onRemoveDefinition={onRemoveEmbeddedTriggerDefinition}
                />
              </PanelSection>
            ) : null,

            tools: !condition && toolAgent != null
              ? /* v2 §5 - per-node tool toggles for tool-agent-bound nodes */
                (() => {
                  const nodeActions =
                    toolAgent.actions.length > 0
                      ? toolAgent.actions
                      : toolAgent.toolIds.map((id) => ({
                          id,
                          name: id,
                          description: "",
                          connectionKey: null,
                        }));
                  const enabledSet = new Set(enabledToolIds ?? []);
                  const isNotConnected = (action: (typeof nodeActions)[number]) =>
                    action.connectionKey != null &&
                    connectedProviders != null &&
                    !connectedProviders.has(action.connectionKey);
                  const disconnectedIds = nodeActions
                    .filter((a) => isNotConnected(a))
                    .map((a) => a.id);
                  const total = nodeActions.length;
                  const onCount = nodeActions.reduce((n, a) => {
                    if (isNotConnected(a) || !enabledSet.has(a.id)) return n;
                    return n + 1;
                  }, 0);
                  const connectable = total - disconnectedIds.length;
                  const allOn = connectable > 0 && onCount === connectable;
                  return (
                    <PanelSection
                      variant="label"
                      label={t("workflow.tools", "Tools")}
                      gapClassName="gap-1.5"
                      adornment={
                        total > 0 ? (
                          <span
                            className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md shadow-elevation-0 px-[8px] py-[4px] text-caption font-semibold leading-none tabular-nums ${
                              onCount === 0
                                ? "bg-[var(--bg-tertiary)] text-[var(--text-disabled)]"
                                : "bg-[var(--accent-orange)]/12 text-[var(--accent-orange)]"
                            }`}
                          >
                            {t("workflow.toolsOnCount", "{{on}}/{{total}} on", { on: onCount, total })}
                          </span>
                        ) : null
                      }
                      trailing={
                        connectable > 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              onPatchOverrides({
                                enabledToolIds: allOn
                                  ? []
                                  : nodeActions.filter((a) => !isNotConnected(a)).map((a) => a.id),
                              })
                            }
                            className="shrink-0 rounded-[6px] text-[11px] font-medium leading-none text-[var(--text-muted)] transition-colors hover:text-[var(--text-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                          >
                            {allOn ? t("workflow.disableAll", "Disable all") : t("workflow.enableAll", "Enable all")}
                          </button>
                        ) : null
                      }
                    >
                      <p
                        className="m-0 text-[11px] font-normal leading-[1.3] text-[var(--text-muted)]"
                      >
                        {t("workflow.toolsHint", "Enable the tools this agent should use. Disconnected tools must be connected on the Connections page first.")}
                      </p>
                      {total === 0 ? (
                        <p
                          className="text-small font-medium leading-[1.35] text-[var(--text-disabled)]"
                        >
                          {t("workflow.noToolsConfigured", "This tool agent has no tools configured.")}
                        </p>
                      ) : (
                        <ul
                          className="m-0 max-h-56 w-full list-none overflow-y-auto rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] p-0"
                          aria-label={t("workflow.tools", "Tools")}
                        >
                          {nodeActions.map((action) => {
                            const notConnected = isNotConnected(action);
                            const isOff = notConnected || !enabledSet.has(action.id);
                            const actionLabel = shortActionName(action);
                            return (
                              <Tooltip
                                key={action.id}
                                label={
                                  notConnected
                                    ? t("workflow.notConnectedConnectHint", "Not connected - connect on the Connections page")
                                    : action.id
                                }
                              >
                                <li
                                  className={`border-b border-solid border-[var(--color-border-subtle)] px-2.5 py-1.5 transition-colors last:border-b-0 ${
                                    isOff ? "bg-[var(--bg-secondary)]" : ""
                                  } ${
                                    // An off tool stays readable so it can be turned on; one that cannot be turned on recedes.
                                    notConnected ? "opacity-60" : ""
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`flex size-6 shrink-0 items-center justify-center rounded-[7px] border-[1.2px] border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] ${
                                        isOff ? "grayscale" : ""
                                      }`}
                                      aria-hidden
                                    >
                                      <ProviderIcon slug={action.id} size={14} className="shrink-0" />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <p
                                        className={`m-0 truncate text-small font-medium leading-[1.25] ${isOff ? "text-[var(--text-muted)]" : "text-[var(--text-secondary)]"}`}
                                      >
                                        {actionLabel}
                                      </p>
                                      {action.description && !notConnected ? (
                                        <p
                                          className="m-0 truncate text-[11px] font-normal leading-[1.3] text-[var(--text-muted)]"
                                        >
                                          {action.description.replace(/^\[[^\]]+\]\s*/, "")}
                                        </p>
                                      ) : null}
                                      {notConnected ? (
                                        <p
                                          className="m-0 flex items-center gap-1 text-[11px] font-medium leading-[1.3] text-[var(--text-muted)]"
                                        >
                                          <Lock className="size-3 shrink-0" strokeWidth={2} aria-hidden />
                                          <span className="truncate">{t("workflow.notConnected", "Not connected")}</span>
                                        </p>
                                      ) : null}
                                    </div>
                                    <Switch
                                      size="sm"
                                      on={!isOff}
                                      disabled={notConnected}
                                      ariaLabel={actionLabel}
                                      onChange={() => {
                                        const next = new Set(enabledToolIds ?? []);
                                        if (next.has(action.id)) next.delete(action.id);
                                        else next.add(action.id);
                                        for (const id of disconnectedIds) next.delete(id);
                                        onPatchOverrides({ enabledToolIds: [...next] });
                                      }}
                                    />
                                  </div>
                                </li>
                              </Tooltip>
                            );
                          })}
                        </ul>
                      )}
                    </PanelSection>
                  );
                })()
              : null,

            // Figma 4287:112776 — Parent Nodes
            parents: (
              <PanelSection variant="label" label={t("workflow.parentNodesReadOnly", "Parent nodes - Read only")}>
                {upstreamEdges.length === 0 ? (
                  <p
                    className="text-small font-medium leading-[1.35] text-[var(--text-disabled)]"
                  >
                    {t("workflow.noUpstreamNodes", "No upstream nodes yet. Drag another node’s output here, or drag from this input to that node’s output.")}
                  </p>
                ) : (
                  <ul
                    className="m-0 w-full list-none rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] p-0"
                    aria-label={t("workflow.agent.upstreamNodes", "Upstream nodes")}
                  >
                    {upstreamEdges.map((e) => {
                      const fromTrigger = e.fromKind === "trigger" ? triggers.find((t) => t.id === e.fromId) : null;
                      const fromAgent = e.fromKind === "agent" ? agents.find((a) => a.id === e.fromId) : null;
                      const title =
                        e.fromKind === "trigger"
                          ? fromTrigger
                            ? workflowTriggerPrimaryLabel(fromTrigger)
                            : t("workflow.trigger", "Trigger")
                          : fromAgent?.assigned && fromAgent.libraryName
                            ? fromAgent.libraryName
                            : t("workflow.assignAnAgent", "Assign an Agent");
                      const subtitle =
                        e.fromKind === "trigger"
                          ? fromTrigger
                            ? workflowTriggerSecondaryLabel(fromTrigger)
                            : t("workflow.trigger", "Trigger")
                          : t("workflow.agentLabel", "Agent");
                      const fromLinked =
                        Boolean(fromAgent?.assigned && fromAgent.libraryName && fromAgent.libraryName.length > 0);
                      const fromVisual = workflowAgentVisualByLabel(
                        [...libraryOptions, ...integrationOptions],
                        fromAgent?.libraryName,
                        fromLinked,
                      );
                      const RowIcon = fromVisual.Icon;
                      const reconGreen =
                        fromAgent?.assigned && fromAgent.libraryName === "Reconciliation" && isLatePaymentContact;
                      const agentIconClass = reconGreen ? "text-[var(--accent-green)]" : fromVisual.className;
                      const agentIconStyle =
                        !reconGreen && fromVisual.color ? { color: fromVisual.color } : undefined;
                      return (
                        <li
                          key={e.id}
                          className="flex w-full items-center gap-2 border-b border-solid border-[var(--color-border-subtle)] p-2 last:border-b-0"
                        >
                          <span className="flex min-w-0 flex-1 items-center gap-2">
                            <span className="flex min-w-0 flex-1 items-center gap-[11px]">
                              {e.fromKind === "trigger" ? (
                                <span className={`size-9 rounded-[14px] ${WORKFLOW_AGENT_ICON_BADGE_CLASS}`}>
                                  <Zap className="size-5 shrink-0" {...WORKFLOW_ZAP_SOLID} aria-hidden />
                                </span>
                              ) : (
                                <span className={`size-9 rounded-[14px] ${WORKFLOW_AGENT_ICON_BADGE_CLASS}`}>
                                  {fromVisual.providerIconSlug ? (
                                    <ProviderIcon slug={fromVisual.providerIconSlug} size={18} className="shrink-0" />
                                  ) : (
                                    <RowIcon className={`size-[18px] shrink-0 ${agentIconClass}`} style={agentIconStyle} strokeWidth={2} aria-hidden />
                                  )}
                                </span>
                              )}
                              <span className="flex min-w-0 flex-col text-left">
                                <span
                                  className="truncate text-body font-medium text-[var(--text-primary)]"
                                >
                                  {title}
                                </span>
                                <span
                                  className="text-small font-medium leading-[1.25] text-[var(--text-muted)]"
                                >
                                  {subtitle}
                                </span>
                              </span>
                            </span>
                            {isLatePaymentContact ? (
                              <ChevronRight className="size-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
                            ) : null}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </PanelSection>
            ),

            run: runStep != null ? <WorkflowInspectorRunIO step={runStep} nodeLabels={nodeLabels} /> : null,
          }}
        />
      </OverlayScrollArea>
    </div>
  );
}
