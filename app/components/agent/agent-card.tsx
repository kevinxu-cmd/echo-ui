import { type ReactNode } from "react";

import { AgentIconBadge } from "~/components/agent/agent-icon-picker";
import { providerMarkSlug } from "~/components/icons/provider-icon";
import { ConnectorMarks } from "~/components/ui/molecules/connector-marks";
import { LibraryCard, TagsCell } from "~/components/ui/molecules/library-card";
import { cardArt } from "~/utils/card-art";
import { categoryFromTags } from "~/utils/card-category";
import { isToolAgent } from "~/lib/tool-agent";


/** Excerpt cap for card blurbs; ~3 clamped lines at card width. */
export const AGENT_CARD_BLURB_MAX = 220;

// Re-exported so the Agent Library and the chat setup wizard keep importing
// their list-view tag column from here.
export { TagsCell };

export type AgentCardProps = {
  id?: string;
  className?: string;
  /**
   * Absolutely-positioned interactive layer (`absolute inset-0 z-0`): the
   * library passes a Link, the setup wizard a selection button. Card content
   * sits above it as pointer-events-none; interactive bits in `headerTrailing`
   * must re-enable pointer events themselves.
   */
  overlay?: ReactNode;
  iconName?: string | null;
  color?: string | null;
  name: string;
  blurb: string;
  /** Lines the blurb clamps to; the library's three unless a tighter surface asks for two. */
  blurbLines?: 2 | 3;
  tags?: string[];
  connectorProviders?: string[];
  showToolMark?: boolean;
  publisher: string;
  /** Pre-formatted publish date, e.g. "Jul 13". */
  publishedOn: string | null;
  /** Pre-formatted run count, e.g. "1,234 runs". */
  runs: string | null;
  /** Right after the name: the version badge; see `LibraryCard`. */
  nameBadge?: ReactNode;
  headerTrailing?: ReactNode;
  pinned?: boolean;
  /** Holds the hover border treatment (selection surfaces). */
  selected?: boolean;
};

/**
 * Published-agent card, shared by the Agent Library grid and the chat setup
 * wizard's selector. A thin adapter over `LibraryCard`: it supplies the agent
 * icon badge, the connector marks, tags as the meta row, and
 * publisher/date/runs as the tray.
 */
export function AgentCard({
  id,
  className,
  overlay,
  iconName,
  color,
  name,
  blurb,
  blurbLines,
  tags,
  connectorProviders = [],
  showToolMark = false,
  publisher,
  publishedOn,
  runs,
  nameBadge,
  headerTrailing,
  pinned = false,
  selected = false,
}: AgentCardProps) {
  const toolAgent = isToolAgent(tags);
  return (
    <LibraryCard
      id={id}
      className={className}
      overlay={overlay}
      art={cardArt(
        id ?? name,
        toolAgent ? "agent-tool" : "agent-chat",
        "banner",
        categoryFromTags(tags ?? []),
      )}
      icon={
        <AgentIconBadge
          iconName={iconName}
          providerSlug={toolAgent ? providerMarkSlug(iconName, connectorProviders) : null}
          color={color}
          size="xs"
        />
      }
      name={name}
      connectors={
        connectorProviders.length > 0 || showToolMark ? (
          <ConnectorMarks providers={connectorProviders} showToolMark={showToolMark} />
        ) : null
      }
      blurb={blurb}
      blurbLines={blurbLines}
      meta={tags && tags.length > 0 ? <TagsCell tags={tags} /> : undefined}
      trayLeading={
        <>
          {publisher}
          {publishedOn ? <span className="text-[color:color-mix(in_srgb,var(--text-muted)_72%,transparent)] tabular-nums"> · {publishedOn}</span> : null}
        </>
      }
      trayTrailing={runs}
      nameBadge={nameBadge}
      headerTrailing={headerTrailing}
      pinned={pinned}
      selected={selected}
    />
  );
}
