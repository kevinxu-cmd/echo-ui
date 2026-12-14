/**
 * Right-hand overview panel for the workflow editor (shown when no node is
 * selected). Renders the workflow's identity, sharing scope, invoke endpoints,
 * start trigger, last run, node overview, and connected tools. "Check workflow"
 * lives on the canvas (WorkflowCheckDock), not here.
 *
 * Pure derivations live in `workflow-overview-logic.ts`; this file is only the
 * presentation + wiring. The root is the reader-arranged stack of sections
 * (`PanelSections`) — the panel host (`WorkflowEditorPanel`) owns the scroll
 * container (its `ScrollFade`).
 */
import { useState, type ReactNode } from "react";
import { Check, ChevronRight, Copy, Plus, Zap } from "lucide-react";

import { useTimeZone } from "~/hooks/use-time-zone";
import { useAutosizeTextarea } from "~/lib/use-autosize-textarea";
import { AgentIconPicker } from "~/components/agent/agent-icon-picker";
import { TeamScopeDropdown } from "~/components/agent/team-scope-dropdown";
import { ProviderIcon } from "~/components/icons/provider-icon";
import type { CanvasNodeKind } from "~/components/workflow/canvas-model";
import { PanelSection, PanelSections } from "~/components/ui/organisms/detail-panel";
import { StatusChip } from "~/components/workflow/step-io";
import {
  formatRunMetrics,
  type OverviewNode,
  type PrimaryTriggerSummary,
  type WorkflowToolChip,
} from "~/components/workflow/workflow-overview-logic";
import type { TeamOption } from "~/lib/agents.server";
import { visibilityRequiresTeams, visibilityUsesTeamPicker } from "~/lib/resource-visibility";
import type { RunSummary, WorkflowVisibility } from "~/lib/workflows.mappers";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { cn } from "~/utils/cn";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/molecules/select";

/** Every section the overview can show, in the order the app ships them. */
const OVERVIEW_SECTIONS = ["identity", "sharing", "endpoint", "start", "lastRun", "nodes", "tools"] as const;

/** A read-only identity field shows no caret, so keyboard focus needs the ring the node panels' fields draw. */
const READ_ONLY_FIELD_CLASS = "cursor-default focus-visible:shadow-[var(--shadow-focus)]";

/** Visual for a single node-overview row — resolved by the host from graph state. */
export type OverviewNodeVisual = { title: string; subtitle: string; icon: ReactNode };

export type WorkflowOverviewPanelProps = {
  identity: {
    name: string;
    onNameChange: (name: string) => void;
    /** A quiet line under the name, e.g. that another workflow already has it. */
    nameHint?: ReactNode;
    /** Versioned snapshot field, saved with the same commit as the graph. */
    description: string;
    onDescriptionChange: (description: string) => void;
    /** Icon-only generate control, placed beside the description it fills. */
    descriptionGenerate?: ReactNode;
    /** Shown under the description only when generating failed. */
    descriptionError?: ReactNode;
    readOnly: boolean;
    placeholder: string;
    iconName: string;
    iconColor: string;
    onIconChange: (iconName: string) => void;
    onIconColorChange: (color: string) => void;
  };
  sharing: {
    visibility: WorkflowVisibility;
    selectedTeamIds: string[];
    membershipTeams: TeamOption[];
    isOrgAdmin: boolean;
    /** Undefined disables the whole sharing section (e.g. viewing a historical version). */
    onVisibilityChange?: (visibility: WorkflowVisibility, teamIds: string[]) => void;
  };
  endpoint: {
    runsUrl: string | null;
    webhookUrl: string | null;
    hasWebhookToken: boolean;
  };
  /** Trigger summary only - "Check workflow" and its verdict live on the
   *  canvas now (WorkflowCheckDock / WorkflowCheckMessages). */
  start: {
    primary: PrimaryTriggerSummary | null;
    /** Trigger node on the canvas with no kind chosen yet (see
     *  `unconfiguredTriggerTarget`). Only read when `primary` is null: the CTA
     *  then opens that node's picker instead of offering to add a second trigger,
     *  which a definition may not have. */
    unconfigured: { triggerId: string; definitionId: string } | null;
    active: boolean;
    onOpenTrigger: (triggerId: string, definitionId: string) => void;
    onAddTrigger: () => void;
  };
  /** `run: null` hides the last-run section. Live status is not a separate
   *  field — `run.status` (rendered via `StatusChip`) already reflects it. */
  lastRun: {
    run: RunSummary | null;
    onViewTrace: (() => void) | null;
    /** True when `run`'s node counts are a just-enqueued placeholder (0 of N),
     *  not real data yet — the nodes chip is omitted rather than showing a
     *  misleading "0/N nodes". */
    provisionalCounts?: boolean;
  };
  nodes: {
    items: OverviewNode[];
    visuals: (n: OverviewNode) => OverviewNodeVisual;
    onFocusNode: (kind: CanvasNodeKind, id: string) => void;
  };
  tools: WorkflowToolChip[];
};

/** Contextual guidance for the sharing scope — surfaced as the label's tooltip. */
function sharingHintFor(visibility: WorkflowVisibility, t: TFunction): string {
  if (visibility === "org_level") {
    return t("workflow.overview.sharingHintOrg", "Everyone in your organization can see and edit this draft.");
  }
  if (visibility === "team_level") {
    return t("workflow.overview.sharingHintTeam", "Required - members of these teams can see and edit this draft.");
  }
  return t(
    "workflow.overview.sharingHintPersonal",
    "Optional - leave empty for just you, or pick teams whose admins can also edit this draft.",
  );
}

/** Copy-to-clipboard icon button with a transient copied state (mirrors the trigger inspector). */
function CopyIconButton({ value, label }: { value: string; label: string }) {
  const { t } = useTranslation("common");
  const [copied, setCopied] = useState(false);
  const copiedLabel = t("workflow.copied", "Copied");
  const onCopy = () => {
    if (!navigator.clipboard?.writeText) return;
    void navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <Tooltip label={copied ? copiedLabel : label}>
      <button
        type="button"
        onClick={onCopy}
        aria-label={copied ? copiedLabel : label}
        className="flex size-7 shrink-0 items-center justify-center rounded-[6px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        {copied ? (
          <Check className="size-3.5" strokeWidth={2} aria-hidden />
        ) : (
          <Copy className="size-3.5" strokeWidth={2} aria-hidden />
        )}
      </button>
    </Tooltip>
  );
}

/** One invoke-URL row: a method chip, the mono URL, and a copy button. */
function EndpointRow({ chip, url }: { chip: string; url: string }) {
  const { t } = useTranslation("common");
  return (
    <div className="flex items-center gap-2">
      <span className="shrink-0 text-[10px] font-semibold uppercase text-[var(--accent-dark-green)]">
        {chip}
      </span>
      <Tooltip label={url}>
        <span
          className="min-w-0 flex-1 truncate font-mono text-[12px] text-[var(--text-secondary)]"
        >
          {url}
        </span>
      </Tooltip>
      <CopyIconButton value={url} label={t("workflow.overview.copyChipUrl", "Copy {{chip}} URL", { chip })} />
    </div>
  );
}

export function WorkflowOverviewPanel({
  identity,
  sharing,
  endpoint,
  start,
  lastRun,
  nodes,
  tools,
}: WorkflowOverviewPanelProps) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const onVisibilityChange = sharing.onVisibilityChange;
  const primary = start.primary;
  const unconfiguredTrigger = start.unconfigured;
  const run = lastRun.run;
  // One line by default, a second when the text wraps, never more.
  const descriptionField = useAutosizeTextarea(identity.description, 2);

  return (
    <PanelSections
      panel="workflow-overview"
      order={OVERVIEW_SECTIONS}
      sections={{
        identity: (
          <PanelSection variant="label" label={t("workflow.overview.workflow", "Workflow")}>
            <div className="flex items-center gap-2">
              <AgentIconPicker
                iconName={identity.iconName}
                color={identity.iconColor}
                onIconChange={identity.onIconChange}
                onColorChange={identity.onIconColorChange}
                disabled={identity.readOnly}
              />
              <input
                type="text"
                value={identity.name}
                onChange={(e) => identity.onNameChange(e.target.value)}
                readOnly={identity.readOnly}
                placeholder={identity.placeholder}
                aria-label={t("workflow.overview.workflowName", "Workflow name")}
                className={cn(
                  "h-10 min-w-0 flex-1 rounded-[2px] border-0 bg-transparent text-[22px] font-semibold leading-none tracking-[-0.44px] placeholder:text-[var(--text-disabled)] focus:outline-none",
                  identity.name.trim() ? "text-[var(--text-primary)]" : "text-[var(--text-disabled)]",
                  identity.readOnly && READ_ONLY_FIELD_CLASS,
                )}
                style={{ fontFamily: "var(--font-heading)" }}
              />
            </div>
            {identity.nameHint}
            {/* The generate icon rides beside the text's first line, so it costs
                the section no row of its own. */}
            {/* The padding lives here, not on the textarea, so a scrolled third line
                clips at the text's edge instead of showing half a line in the padding. */}
            <div className="flex items-start gap-1 py-1">
              {/* Inline-edit fields, like a document title: the caret is the focus
                  cue, so no ring - a text field matches :focus-visible on every click.
                  A read-only field draws no caret, so it keeps the ring (READ_ONLY_FIELD_CLASS). */}
              <textarea
                ref={descriptionField.ref}
                value={identity.description}
                onChange={(e) => identity.onDescriptionChange(e.target.value)}
                // Back to the opening line once the reader is done, wherever the caret left it.
                onBlur={(e) => {
                  e.currentTarget.scrollTop = 0;
                }}
                readOnly={identity.readOnly}
                placeholder={t("workflow.overview.addDescription", "Add a description")}
                aria-label={t("workflow.overview.workflowDescription", "Workflow description")}
                rows={1}
                className={cn(
                  "w-full min-w-0 flex-1 resize-none rounded-[2px] border-0 bg-transparent p-0 text-small leading-[18px] text-[var(--text-secondary)] placeholder:text-[var(--text-disabled)] focus:outline-none",
                  identity.readOnly && READ_ONLY_FIELD_CLASS,
                )}
              />
              {identity.descriptionGenerate}
            </div>
            {identity.descriptionError}
          </PanelSection>
        ),

        sharing: onVisibilityChange ? (
          <PanelSection
            variant="label"
            label={t("workflow.overview.sharing", "Sharing")}
            labelTitle={sharingHintFor(sharing.visibility, t)}
          >
            <span id="workflow-sharing-hint" className="sr-only">
              {sharingHintFor(sharing.visibility, t)}
            </span>
            {/* Tier + teams read as one control, so they share a single 32px row. */}
            <div className="flex min-w-0 items-center gap-1.5">
              <Select
                value={sharing.visibility}
                disabled={identity.readOnly}
                onValueChange={(value) => {
                  const next = value as WorkflowVisibility;
                  onVisibilityChange(next, next === "org_level" ? [] : sharing.selectedTeamIds);
                }}
              >
                {/* Dressed as the team picker beside it, so the two read as one control. */}
                <SelectTrigger
                  size="sm"
                  aria-label={t("workflow.overview.draftVisibility", "Workflow draft visibility")}
                  aria-describedby="workflow-sharing-hint"
                  className={cn(
                    "min-w-10 cursor-pointer rounded-[8px] border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] font-medium hover:border-[var(--border-default)] disabled:cursor-default",
                    "[&>svg]:size-3.5 [&>svg]:text-[var(--text-secondary)]",
                    visibilityUsesTeamPicker(sharing.visibility) ? "w-[112px] shrink-0" : "w-full",
                  )}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem className="py-1 text-small" value="personal">{t("workflow.overview.personal", "Personal")}</SelectItem>
                  {sharing.isOrgAdmin || sharing.membershipTeams.some((team) => team.isTeamAdmin) ? (
                    <SelectItem className="py-1 text-small" value="team_level">{t("workflow.team", "Team")}</SelectItem>
                  ) : sharing.visibility === "team_level" ? (
                    <SelectItem className="py-1 text-small" value="team_level" disabled>
                      {t("workflow.overview.teamAdminOnly", "Team (team admin only)")}
                    </SelectItem>
                  ) : null}
                  {sharing.isOrgAdmin ? (
                    <SelectItem className="py-1 text-small" value="org_level">{t("workflow.organization", "Organization")}</SelectItem>
                  ) : sharing.visibility === "org_level" ? (
                    <SelectItem className="py-1 text-small" value="org_level" disabled>
                      {t("workflow.overview.orgAdminOnly", "Organization (org admin only)")}
                    </SelectItem>
                  ) : null}
                </SelectContent>
              </Select>
              {visibilityUsesTeamPicker(sharing.visibility) ? (
                <div className="min-w-0 flex-1">
                  <TeamScopeDropdown
                    compact
                    teams={
                      sharing.visibility === "team_level" && !sharing.isOrgAdmin
                        ? sharing.membershipTeams.filter((t) => t.isTeamAdmin)
                        : sharing.membershipTeams
                    }
                    selectedIds={sharing.selectedTeamIds}
                    onChange={(ids) => onVisibilityChange(sharing.visibility, ids)}
                    required={visibilityRequiresTeams(sharing.visibility)}
                    disabled={identity.readOnly}
                  />
                </div>
              ) : null}
            </div>
          </PanelSection>
        ) : null,

        endpoint: (
          <PanelSection variant="label" label={t("workflow.overview.apiEndpoint", "API endpoint")}>
            {endpoint.runsUrl != null ? (
              <div className="flex flex-col gap-1.5">
                <EndpointRow chip="POST" url={endpoint.runsUrl} />
                {endpoint.hasWebhookToken && endpoint.webhookUrl ? (
                  <EndpointRow chip="HOOK" url={endpoint.webhookUrl} />
                ) : null}
              </div>
            ) : (
              <p className="text-[12px] leading-snug text-[var(--text-muted)]">
                {t("workflow.overview.saveDraftForUrl", "Save the draft to get an invoke URL")}
              </p>
            )}
          </PanelSection>
        ),

        start: (
          <PanelSection variant="label" label={t("workflow.overview.start", "Start")}>
            {primary ? (
              <button
                type="button"
                onClick={() => start.onOpenTrigger(primary.triggerId, primary.definitionId)}
                className="flex items-center gap-2.5 rounded-[10px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] px-3 py-2 text-left transition-colors hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)]">
                  <Zap className="size-4 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-1.5">
                    <span className="min-w-0 truncate text-[13px] font-medium text-[var(--text-primary)]">
                      {primary.summary.label}
                    </span>
                    {primary.extraCount > 0 ? (
                      <span className="shrink-0 rounded-md shadow-elevation-0 bg-[var(--bg-tertiary)] px-[8px] py-[4px] text-[10px] font-medium text-[var(--text-muted)]">
                        {t("workflow.overview.moreCount", "+{{count}} more", { count: primary.extraCount })}
                      </span>
                    ) : null}
                  </span>
                  {primary.summary.detail ? (
                    <span className="min-w-0 truncate text-[11px] text-[var(--text-muted)]">
                      {primary.summary.detail}
                    </span>
                  ) : null}
                </span>
                <Tooltip label={start.active ? t("workflow.active", "Active") : t("workflow.overview.off", "Off")}>
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      start.active ? "bg-[var(--accent-green)]" : "bg-[var(--text-disabled)]",
                    )}
                    aria-hidden
                  />
                </Tooltip>
                <span className="sr-only">
                  {start.active ? t("workflow.active", "Active") : t("workflow.overview.off", "Off")}
                </span>
              </button>
            ) : unconfiguredTrigger ? (
              <div data-tour="workflow-trigger" className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    start.onOpenTrigger(
                      unconfiguredTrigger.triggerId,
                      unconfiguredTrigger.definitionId,
                    )
                  }
                  className="flex items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[var(--color-border-subtle)] bg-transparent px-3 py-2.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-default)] hover:bg-[var(--bg-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  <Zap className="size-4 shrink-0" strokeWidth={2} aria-hidden />
                  {t("workflow.overview.chooseTriggerType", "Choose a trigger type")}
                </button>
                <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                  {t("workflow.overview.triggerNoType", "The trigger on the canvas has no type yet - pick how this workflow starts.")}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={start.onAddTrigger}
                  className="flex items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[var(--color-border-subtle)] bg-transparent px-3 py-2.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-default)] hover:bg-[var(--bg-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  <Plus className="size-4 shrink-0" strokeWidth={2} aria-hidden />
                  {t("workflow.overview.addTrigger", "Add a trigger")}
                </button>
                <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                  {t("workflow.overview.emptyTriggerHint", "An empty trigger lands on the canvas - pick how it starts next.")}
                </p>
              </div>
            )}
          </PanelSection>
        ),

        lastRun: run ? (
          <PanelSection
            variant="label"
            label={t("workflow.overview.lastRun", "Last run")}
            trailing={
              lastRun.onViewTrace ? (
                <button
                  type="button"
                  onClick={lastRun.onViewTrace}
                  className="shrink-0 rounded-[4px] text-[11px] font-medium text-[var(--accent-blue)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  {t("workflow.overview.viewFullTrace", "View full trace")}
                </button>
              ) : null
            }
          >
            {(() => {
              const metrics = formatRunMetrics(run, Date.now(), timeZone);
              const detailParts = (
                [
                  ["duration", metrics.durationLabel],
                  ["tokens", metrics.tokensLabel],
                  ["cost", metrics.costLabel],
                  ["nodes", lastRun.provisionalCounts ? null : metrics.nodesLabel],
                ] as [string, string | null][]
              ).filter((entry): entry is [string, string] => entry[1] != null);
              return (
                <div className="flex flex-col gap-1.5 rounded-[10px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <StatusChip status={run.status} />
                    {metrics.timeLabel ? (
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                        {metrics.timeLabel}
                      </span>
                    ) : null}
                  </div>
                  {detailParts.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      {detailParts.map(([key, label], i) => (
                        <span key={key} className="flex items-center gap-1.5">
                          {i > 0 ? <span aria-hidden>·</span> : null}
                          {label}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })()}
          </PanelSection>
        ) : null,

        nodes: (
          <PanelSection
            variant="label"
            label={t("workflow.overview.nodeOverview", "Node overview")}
            trailing={
              nodes.items.length > 0 ? (
                <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                  {t("workflow.overview.clickToFocus", "Click to focus on canvas")}
                </span>
              ) : null
            }
          >
            {nodes.items.length > 0 ? (
              <div className="flex flex-col gap-1">
                {nodes.items.map((item) => {
                  const visual = nodes.visuals(item);
                  return (
                    <button
                      key={`${item.kind}:${item.node.id}`}
                      type="button"
                      onClick={() => nodes.onFocusNode(item.kind, item.node.id)}
                      className="flex items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)]">
                        {visual.icon}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="min-w-0 truncate text-[13px] font-medium text-[var(--text-primary)]">
                          {visual.title}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">{visual.subtitle}</span>
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-[var(--text-muted)]"
                        strokeWidth={2}
                        aria-hidden
                      />
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                {t("workflow.overview.noNodesYet", "No nodes yet - drag from the palette to start.")}
              </p>
            )}
          </PanelSection>
        ),

        tools: tools.length > 0 ? (
          <PanelSection variant="label" label={t("workflow.overview.tools", "Tools")}>
            <div className="flex flex-wrap gap-1.5">
              {tools.map((chip) => {
                const label = chip.connected
                  ? chip.provider
                  : t("workflow.overview.providerNotConnected", "{{provider}} - not connected", {
                      provider: chip.provider,
                    });
                return (
                  <Tooltip key={chip.provider} label={label}>
                    <span
                      role="img"
                      aria-label={label}
                      className="relative flex size-8 items-center justify-center rounded-[6.4px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)]"
                    >
                      <ProviderIcon slug={chip.provider} size={18} />
                      {!chip.connected ? (
                        <span
                          className="absolute -right-0.5 -top-0.5 size-2 rounded-full border border-solid border-[var(--bg-primary)] bg-[var(--accent-yellow)]"
                          aria-hidden
                        />
                      ) : null}
                    </span>
                  </Tooltip>
                );
              })}
            </div>
          </PanelSection>
        ) : null,
      }}
    />
  );
}
