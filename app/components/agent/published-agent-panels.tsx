import { useMemo } from "react";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";
import { isToolAgent, MIN_ALIGNMENT_ANCHORS } from "~/lib/tool-agent";
import { ScrollFade } from "~/components/scroll-fade";
import type { AgentVisibility, PublishedAgentDetail, ToolCatalogEntry, ToolConnectionEntry } from "~/lib/agents.server";
import { normalizeAgentIconColor, normalizeAgentIconName, resolveAgentLucideIcon } from "~/utils/agent-icons";
import { reflowPromptText } from "~/utils/prompt-format";
import { Badge } from "~/components/ui/atoms/badge";
import { McpCatalog, buildCatalogItems, type McpEnabledState, type McpToolItem } from "~/components/agent/mcp-catalog";


export type PublishedAgentPanelData = {
  id: string;
  name: string;
  systemPrompt: string;
  /** The author's own sentence. "" when nobody wrote one. */
  description: string;
  model: string;
  tags: string[];
  keywords: string[];
  visibility: AgentVisibility;
  teamIds?: string[];
  teamNames?: string[];
  iconName?: string | null;
  color?: string | null;
  createdByName?: string | null;
  enabledTools: string[];
  toolCatalog: ToolCatalogEntry[];
  toolConnections: ToolConnectionEntry[];
  isOrgAdmin: boolean;
};

function visibilityLabel(v: AgentVisibility): string {
  switch (v) {
    case "org_level":
      return "Organization";
    case "team_level":
      return "Team";
    default:
      return "Personal";
  }
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline gap-3">
      <span
        className="w-[80px] shrink-0 text-small font-medium text-[var(--text-secondary)]"
      >
        {label}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

type PublishedAgentBasicInfoProps = {
  agent: PublishedAgentPanelData;
};

export function PublishedAgentBasicInfo({ agent }: PublishedAgentBasicInfoProps) {
  const { t } = useTranslation("common");
  const iconName = normalizeAgentIconName(agent.iconName);
  const iconColor = normalizeAgentIconColor(agent.color);
  const IconComponent = resolveAgentLucideIcon(iconName) ?? Lucide.Bot;

  return (
    <div className="flex flex-col gap-0">
      <div className="flex items-center gap-3 px-5 py-4">
        <div
          className="flex size-10 shrink-0 items-center justify-center rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
          aria-hidden
        >
          <IconComponent className="size-5" strokeWidth={2} style={{ color: iconColor }} />
        </div>
        <div className="min-w-0 flex-1">
          <h2
            className="truncate font-heading text-[20px] font-semibold leading-tight tracking-heading text-[var(--text-primary)]"
          >
            {agent.name || t("agent.untitledAgent", "Untitled Agent")}
          </h2>
          {agent.createdByName ? (
            <p className="mt-0.5 truncate text-small leading-tight text-[var(--text-secondary)]">
              {t("agent.publishedBy", "Published by")} {agent.createdByName}
            </p>
          ) : null}
        </div>
      </div>

      {/* The author's sentence, and what the catalog shows if this is listed.
          Lives on the identity block because both published surfaces render it;
          the composite below is only one of them. */}
      {agent.description.trim() !== "" ? (
        <p className="m-0 px-5 pb-4 text-small leading-[1.5] text-[var(--text-secondary)]">
          {agent.description}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 border-t border-solid border-[var(--border-subtle)] px-5 py-4">
        <InfoRow label={t("agent.tags", "Tags")}>
          {agent.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {agent.tags.map((tag) => (
                <Badge key={tag} variant="neutral" size="sm" className="bg-[var(--bg-secondary)] py-1">
                  {tag}
                </Badge>
              ))}
            </div>
          ) : (
            <span className="text-small text-[var(--text-muted)]">{t("agent.noTags", "No tags")}</span>
          )}
        </InfoRow>

        <InfoRow label={t("agent.model", "Model")}>
          <span className="text-small text-[var(--text-primary)]">{agent.model}</span>
        </InfoRow>

        <InfoRow label={t("agent.visibility", "Visibility")}>
          <span className="text-small text-[var(--text-primary)]">{visibilityLabel(agent.visibility)}</span>
          {(agent.teamNames?.length ?? 0) > 0 ? (
            <span className="ml-1 text-small text-[var(--text-secondary)]">
              ({agent.teamNames!.join(", ")})
            </span>
          ) : null}
        </InfoRow>
      </div>
    </div>
  );
}
export function PublishedAgentPromptPanel({ systemPrompt }: { systemPrompt: string }) {
  const { t } = useTranslation("common");
  // Reflow so hard-wrapped source text reads as paragraphs rather than a break
  // after every wrapped line; intended paragraph/list structure is preserved.
  const displayPrompt = reflowPromptText(systemPrompt);
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--bg-primary)]">
      <div className="flex shrink-0 items-center gap-2 border-b border-solid border-[var(--border-subtle)] px-4 py-3">
        <Lucide.SquarePen className="size-4 shrink-0 text-[var(--text-primary)]" strokeWidth={2} aria-hidden />
        <span
          className="text-body font-medium leading-[1.4] text-[var(--text-primary)]"
        >
          {t("agent.prompt", "Prompt")}
        </span>
      </div>
      <ScrollFade className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="p-4">
          <pre
            className="whitespace-pre-wrap font-mono text-small leading-[1.6] tracking-mono text-[var(--text-primary)]"
          >
            {displayPrompt || t("agent.noPromptDefined", "No prompt defined.")}
          </pre>
        </div>
      </ScrollFade>
    </div>
  );
}

export function PublishedAgentAnchorsPanel({ keywords }: { keywords: string[] }) {
  const { t } = useTranslation("common");
  const anchorCount = keywords.length;
  const anchorsMet = anchorCount >= MIN_ALIGNMENT_ANCHORS;

  return (
    <div className="flex shrink-0 flex-col">
      <div
        className="flex h-12 w-full shrink-0 items-center gap-2 border-t border-solid border-[var(--border-subtle)] px-4"
      >
        <Lucide.Tags className="size-4 shrink-0 text-[var(--text-primary)]" strokeWidth={2} aria-hidden />
        <span className="text-body font-medium leading-[1.4] text-[var(--text-primary)]">
          {t("agent.alignmentAnchors", "Alignment anchors")}
        </span>
        <span
          className={`inline-flex min-w-[3.25rem] shrink-0 items-center justify-center rounded-md shadow-elevation-0 border border-solid px-[8px] py-[4px] text-small font-medium tabular-nums leading-none ${
            anchorsMet
              ? "border-[var(--accent-green-tint)] bg-[var(--accent-green-tint)] text-[var(--accent-dark-green)]"
              : "border-[color:color-mix(in_srgb,var(--accent-yellow)_30%,transparent)] bg-[var(--accent-yellow-tint)] text-[var(--accent-dark-yellow)]"
          }`}
        >
          {anchorCount} / {MIN_ALIGNMENT_ANCHORS}
        </span>
      </div>

      <div className="max-h-[240px] overflow-y-auto px-4 pb-4">
        {keywords.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 pt-2">
            {keywords.map((word) => (
              <Badge key={word} variant="neutral" size="sm" className="bg-[var(--bg-secondary)] py-1">
                {word}
              </Badge>
            ))}
          </div>
        ) : (
          <p className="py-4 text-small text-[var(--text-secondary)]">{t("agent.noAlignmentAnchors", "No alignment anchors defined.")}</p>
        )}
      </div>
    </div>
  );
}

export function publishedDetailToPanelData(
  detail: PublishedAgentDetail,
  teamNames: string[] = [],
  tools: {
    catalog?: ToolCatalogEntry[];
    connections?: ToolConnectionEntry[];
    isOrgAdmin?: boolean;
  } = {},
): PublishedAgentPanelData {
  return {
    id: detail.id,
    name: detail.name,
    systemPrompt: detail.systemPrompt,
    description: detail.description,
    model: detail.model,
    tags: detail.tags,
    keywords: detail.keywords,
    visibility: detail.visibility,
    teamIds: detail.teamIds,
    teamNames,
    iconName: detail.iconName,
    color: detail.color,
    createdByName: detail.createdByName,
    enabledTools: detail.enabledTools,
    toolCatalog: tools.catalog ?? [],
    toolConnections: tools.connections ?? [],
    isOrgAdmin: tools.isOrgAdmin ?? false,
  };
}

/** Trim the full catalog to only the tools/actions the agent has enabled.
 *  Integration tools keep only their enabled actions so the reused draft-tab
 *  cards render exactly what's in use. */
function enabledOnlyItems(catalog: ToolCatalogEntry[], enabledToolIds: string[]): McpToolItem[] {
  const enabledIds = new Set(enabledToolIds);
  const out: McpToolItem[] = [];
  for (const tool of buildCatalogItems(catalog)) {
    if (tool.actions.length > 0) {
      const actions = tool.actions.filter((a) => enabledIds.has(a.id));
      if (actions.length > 0) out.push({ ...tool, actions });
    } else if (enabledIds.has(tool.id)) {
      out.push(tool);
    }
  }
  return out;
}

/** A read-only view of the tools this agent uses: the draft editor's tool
 *  catalog (`McpCatalog`) with editing locked, the search and filter header
 *  hidden, and only the enabled tools listed. It renders nothing when the
 *  agent has no enabled tools. */
export function PublishedAgentMcpPanel({
  enabledToolIds,
  catalog,
  connections,
  isOrgAdmin,
}: {
  enabledToolIds: string[];
  catalog: ToolCatalogEntry[];
  connections: ToolConnectionEntry[];
  isOrgAdmin: boolean;
}) {
  const items = useMemo(() => enabledOnlyItems(catalog, enabledToolIds), [catalog, enabledToolIds]);

  // Only the connections whose provider the agent actually uses (avoids showing
  // connected-but-unused providers in this "what's in use" view).
  const usedConnections = useMemo(() => {
    const providers = new Set(
      items
        .filter((t) => t.connectionProvider)
        .map((t) => t.connectionProvider as string),
    );
    return connections.filter((c) => providers.has(c.provider));
  }, [items, connections]);

  // Static read-only enabled state — no mutations reach it (McpCatalog runs with
  // readOnly, so every toggle is locked); this also avoids stale-hydration bugs
  // when switching agents that a useState-backed hook would have.
  const enabledState = useMemo<McpEnabledState>(() => {
    const entries = enabledToolIds.map((toolId) => ({ toolId, configValues: null }));
    return {
      enabledTools: entries,
      toggle: () => {},
      disable: () => {},
      getEntry: (toolId) => entries.find((e) => e.toolId === toolId),
      replaceAll: () => {},
      setToolIds: () => {},
    };
  }, [enabledToolIds]);

  if (items.length === 0) return null;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-t border-solid border-[var(--border-subtle)]">
      <McpCatalog
        items={items}
        toolConnections={usedConnections}
        isOrgAdmin={isOrgAdmin}
        enabledState={enabledState}
        readOnly
        presentational
      />
    </div>
  );
}

export function PublishedAgentPanels({ agent }: { agent: PublishedAgentPanelData }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
      <section className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden border-solid border-[var(--border-subtle)] lg:border-b-0 lg:border-r-[length:var(--stroke-border)]">
        <div className="shrink-0 border-b border-solid border-[var(--border-subtle)]">
          <PublishedAgentBasicInfo agent={agent} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {!isToolAgent(agent.tags) ? (
            <PublishedAgentAnchorsPanel keywords={agent.keywords} />
          ) : null}
          <PublishedAgentMcpPanel
            enabledToolIds={agent.enabledTools}
            catalog={agent.toolCatalog}
            connections={agent.toolConnections}
            isOrgAdmin={agent.isOrgAdmin}
          />
        </div>
      </section>
      <aside className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:max-w-[50%] lg:flex-1">
        <PublishedAgentPromptPanel systemPrompt={agent.systemPrompt} />
      </aside>
    </div>
  );
}
