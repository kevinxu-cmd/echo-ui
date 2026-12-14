import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { VersionBadge, VersionPopover, type VersionListDraftRow, type VersionListRow } from "~/components/library/version-list";
import type { PublishIdentity, PublishedPeer } from "~/components/library/publish-identity-body";
import { Button } from "~/components/ui/atoms/button";
import { PopoverClose } from "~/components/ui/molecules/popover";
import { findPublishClash, type PublishedRef } from "~/lib/publish-clash";
import {
  alsoCalled,
  describeAgentChanges,
  draftFamily,
  modelLabel,
  suggestNames,
  versionLabel,
  type AgentSnapshot,
  type DraftVersionRef,
} from "~/lib/publish-identity";

/** A published agent as the version list and the publish dialog read it. */
export type AgentVersionItem = PublishedRef & {
  model: string;
  prompt: string;
  description: string;
  tags: readonly string[];
  tools: readonly string[];
  temperature: number | null;
  maxTokens: number | null;
  /** Chats started with it. */
  usage: number | null;
  href: string;
};

export function agentSnapshot(item: Pick<AgentVersionItem, "model" | "prompt" | "description" | "tags" | "tools" | "temperature" | "maxTokens">): AgentSnapshot {
  return {
    model: item.model,
    prompt: item.prompt,
    description: item.description,
    tags: item.tags,
    tools: item.tools,
    temperature: item.temperature,
    maxTokens: item.maxTokens,
  };
}

function useUsageText() {
  const { t } = useTranslation();
  return useCallback(
    (usage: number | null) =>
      usage != null && usage > 0
        ? t("publishIdentity.chats", "{{count}} chats", { count: usage, formattedCount: usage.toLocaleString("en-US") })
        : null,
    [t],
  );
}

/** Version list rows for one draft's publishes (newest first), each compared with the one before it. */
export function useAgentVersionRows(versionTitles: readonly DraftVersionRef[]) {
  const usageText = useUsageText();
  return useCallback(
    (family: readonly AgentVersionItem[], compare = true): VersionListRow[] =>
      family.map((item, i) => {
        const before = compare ? family[i + 1] : undefined;
        return {
          id: item.id,
          label: versionLabel(item, versionTitles),
          publishedAt: item.publishedAt,
          publisher: item.publishedByName,
          model: item.model,
          tools: item.tools,
          changes: before ? describeAgentChanges(agentSnapshot(before), agentSnapshot(item)) : null,
          usage: usageText(item.usage),
          href: item.href,
        };
      }),
    [versionTitles, usageText],
  );
}

/**
 * The "v3" badge after a published agent's name, opening every version of
 * its draft. Renders nothing when the version is not known (another person's
 * agent until the API returns version titles).
 */
export function AgentVersionBadge({
  item,
  items,
  versionTitles,
  onShowOnly,
}: {
  item: AgentVersionItem;
  items: readonly AgentVersionItem[];
  versionTitles: readonly DraftVersionRef[];
  /** "Show only these": narrow the library to this draft. */
  onShowOnly?: (draftId: string) => void;
}) {
  const { t } = useTranslation();
  const toRows = useAgentVersionRows(versionTitles);
  const label = versionLabel(item, versionTitles);
  if (!label) return null;
  const family = draftFamily(items, item.sourceDraftId);
  const draftId = item.sourceDraftId;
  return (
    <VersionPopover
      trigger={<VersionBadge label={label} />}
      draftName={item.name}
      rows={toRows(family)}
      currentId={item.id}
      alsoCalled={toRows(alsoCalled(items, item), false)}
      footer={
        onShowOnly && draftId && family.length > 1 ? (
          <PopoverClose asChild>
            <Button variant="outline" size="xs" onClick={() => onShowOnly(draftId)}>
              {t("publishIdentity.showOnlyThese", "Show only these")}
            </Button>
          </PopoverClose>
        ) : null
      }
    />
  );
}

/** The editor's version list: the draft being edited on top, then what it published. */
export function useAgentEditorVersionList({
  draftId,
  draftName,
  headVersionId,
  headLabel,
  items,
  versionTitles,
}: {
  draftId: string | null;
  draftName: string;
  headVersionId: string | null;
  headLabel: string | null;
  items: readonly AgentVersionItem[];
  versionTitles: readonly DraftVersionRef[];
}) {
  const toRows = useAgentVersionRows(versionTitles);
  return useMemo(() => {
    const family = draftFamily(items, draftId);
    const newest = family[0];
    const draft: VersionListDraftRow | null = headLabel
      ? {
          label: headLabel,
          editedSince:
            newest && newest.sourceVersionId && newest.sourceVersionId !== headVersionId
              ? (versionLabel(newest, versionTitles) ?? null)
              : null,
          published: family.some((item) => item.sourceVersionId === headVersionId),
        }
      : null;
    return {
      draftName,
      draft,
      rows: toRows(family),
      alsoCalled: toRows(alsoCalled(items, { id: "", name: draftName, sourceDraftId: draftId }), false),
    };
  }, [draftId, draftName, headVersionId, headLabel, items, versionTitles, toRows]);
}

function peerOf(item: AgentVersionItem, usageText: (n: number | null) => string | null): PublishedPeer {
  return {
    name: item.name,
    publisher: item.publishedByName,
    publishedAt: item.publishedAt,
    facts: [modelLabel(item.model), usageText(item.usage)].filter(Boolean).join(" · ") || null,
    href: item.href,
  };
}

/**
 * What the agent publish dialog says about this publish: the earlier publish
 * of the draft and what changed since it, or the same-name agent and names
 * that would tell the two apart.
 */
export function useAgentPublishIdentity({
  enabled,
  name,
  draftId,
  versionLabel: label,
  target,
  items,
  versionTitles,
  canRename,
}: {
  enabled: boolean;
  name: string;
  draftId: string | null;
  versionLabel: string | null;
  /** The content that will be published. */
  target: AgentSnapshot | null;
  items: readonly AgentVersionItem[];
  versionTitles: readonly DraftVersionRef[];
  canRename: boolean;
}): PublishIdentity | null {
  const usageText = useUsageText();
  return useMemo(() => {
    if (!enabled) return null;
    const clash = findPublishClash({ name, draftId }, items);
    const family = draftFamily(items, draftId);
    const previous = family[0] ?? null;
    const sameItem =
      clash?.kind === "name"
        ? (items.find((item) => item.id === clash.other.id) ?? null)
        : (alsoCalled(items, { id: "", name, sourceDraftId: draftId })[0] ?? null);
    const compareWith = clash?.kind === "name" ? sameItem : previous;
    const traits = target ? [modelLabel(target.model), ...target.tags.filter((tag) => tag !== "tool")] : [];
    const otherTraits = compareWith ? [modelLabel(compareWith.model), ...compareWith.tags] : [];
    return {
      name,
      versionLabel: label,
      clash,
      previous: previous
        ? { label: versionLabel(previous, versionTitles), publishedAt: previous.publishedAt, usage: usageText(previous.usage) }
        : null,
      siblingLabels: family.map((item) => versionLabel(item, versionTitles)).filter((l): l is string => Boolean(l)),
      changes: previous && target ? describeAgentChanges(agentSnapshot(previous), target) : null,
      sameName: sameItem ? peerOf(sameItem, usageText) : null,
      suggestions: suggestNames(name, traits, otherTraits, items.map((item) => item.name)),
      schedule: null,
      canRename,
    };
  }, [enabled, name, draftId, label, target, items, versionTitles, canRename, usageText]);
}
