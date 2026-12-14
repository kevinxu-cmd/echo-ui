import type { Meta, StoryObj } from "@storybook/react-vite";

import { cardArt } from "~/utils/card-art";
import { CARD_CATEGORIES, CATEGORY_LABEL } from "~/utils/card-category";
import { cn } from "~/utils/cn";

import { ConnectorMarks } from "./connector-marks";
import { LibraryCard, TagsCell } from "./library-card";

const meta = {
  title: "Molecules/LibraryCard",
  component: LibraryCard,
  parameters: { layout: "centered" },
  decorators: [
    (Story) => (
      <div className="w-[264px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof LibraryCard>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Mirrors the workflow card's derived-fact pill, inlined so the shell story
 *  does not have to import a domain component. */
const pill =
  "inline-flex shrink-0 items-center rounded-[6px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[var(--text-secondary)]";

const swatch = (
  <div
    className="flex size-6 shrink-0 items-center justify-center rounded-[8px] border-[1.4px] border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
    aria-hidden
  />
);

const art = cardArt("story-card", "agent-chat", "banner");

/** An agent card: a banner with the icon and name, a description clamped to three lines, tags, and a tray with the owner, date, and run count. */
export const Default: Story = {
  args: {
    art,
    icon: swatch,
    name: "Research Assistant",
    blurb: "Answers questions about the internal knowledge base and cites its sources.",
    meta: <TagsCell tags={["research", "internal", "beta"]} />,
    trayLeading: (
      <>
        you<span className="tabular-nums"> · Jul 13</span>
      </>
    ),
    trayTrailing: "1,234 runs",
  },
};

/** Without `meta`, the card leaves the row out entirely. */
export const WithoutMeta: Story = {
  args: {
    art,
    icon: swatch,
    name: "Nightly Sync",
    blurb: "Pushes yesterday's rows into the warehouse every night at 02:00.",
    trayLeading: "Theo Marsh",
    trayTrailing: "8 runs",
  },
};

/** `blurb` takes any node, so an item with no description can show a muted placeholder. */
export const PlaceholderBlurb: Story = {
  args: {
    art,
    icon: swatch,
    name: "Untitled Workflow",
    blurb: <span className="text-[var(--text-muted)]">No description</span>,
    meta: <span className={pill}>4 nodes</span>,
    trayLeading: "you",
  },
};

/**
 * The workflow library's layout: the meta row identifies the thing, so
 * `metaPlacement="above-blurb"` puts it under the banner, and `blurbLines={2}`
 * clamps the description to two lines.
 */
export const MetaAboveBlurb: Story = {
  args: {
    art,
    icon: swatch,
    name: "Review Pull Request",
    blurb: "Reviews an opened pull request with three parallel reviewers and posts the verdict.",
    blurbLines: 2,
    metaPlacement: "above-blurb",
    meta: (
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className={pill}>Webhook</span>
        <span className={cn(pill, "tabular-nums")}>10 nodes</span>
      </span>
    ),
    trayLeading: (
      <>
        you<span className="tabular-nums"> · Jul 24</span>
      </>
    ),
    trayTrailing: "Ran 3d · 12 runs",
  },
};

/**
 * `media` is an optional band above the description; the workflow library shows
 * a graph thumbnail there. A card without it takes no space for it.
 */
export const WithMedia: Story = {
  args: {
    art,
    icon: swatch,
    name: "Nightly Warehouse Sync",
    blurb: "Pushes yesterday's rows into the warehouse every night at 02:00.",
    blurbLines: 2,
    metaPlacement: "above-blurb",
    meta: (
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className={pill}>Schedule</span>
        <span className={cn(pill, "tabular-nums")}>4 nodes</span>
      </span>
    ),
    media: (
      <svg viewBox="0 0 106 44" height={44} className="w-full text-[var(--text-muted)]" aria-hidden>
        <g stroke="currentColor" strokeOpacity={0.45} fill="none">
          <path d="M8 22L30 22M42 22L64 22M76 22L98 22" strokeLinecap="round" />
        </g>
        <g fill="currentColor">
          <circle cx="4" cy="22" r="3.5" />
          <rect x="33" y="19" width="5.5" height="5.5" rx="1.5" fillOpacity={0.75} />
          <rect x="67" y="19" width="5.5" height="5.5" rx="1.5" fillOpacity={0.75} />
          <rect x="99" y="19" width="5.5" height="5.5" rx="1.5" fillOpacity={0.75} />
        </g>
      </svg>
    ),
    trayLeading: "you",
    trayTrailing: "12 runs",
  },
};

/** `selected` holds the hover border, for a card on a selection surface. */
export const Selected: Story = {
  args: {
    art,
    icon: swatch,
    name: "Selected Card",
    blurb: "The selection surface holds the hover border treatment.",
    selected: true,
    trayLeading: "you",
  },
};

/** A long name truncates in the banner, and the description clamps at `blurbLines`. */
export const LongName: Story = {
  args: {
    art,
    icon: swatch,
    name: "A workflow with a name long enough to need truncation in the header row",
    blurb: "Names truncate; blurbs clamp to three lines.",
    trayLeading: "you",
    trayTrailing: "3 runs",
  },
};

/** Everything the banner can hold at once: the icon, a long name, connector marks, and a menu button in `headerTrailing`. */
export const BannerFull: Story = {
  args: {
    art,
    icon: swatch,
    name: "Incident Postmortem Drafter",
    connectors: (
      <span className="flex shrink-0 items-center gap-1" aria-hidden>
        <span className="size-3.5 rounded-[3px] bg-[var(--text-disabled)]" />
        <span className="size-3.5 rounded-[3px] bg-[var(--text-disabled)]" />
        <span className="shrink-0 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
          +2
        </span>
      </span>
    ),
    headerTrailing: (
      <span className="pointer-events-auto -my-1 -mr-1.5 flex size-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--text-muted)]">
        ···
      </span>
    ),
    blurb: "Everything the banner can carry at once, on the longest name that still fits.",
    trayLeading: "you",
    trayTrailing: "41 runs",
  },
};

/**
 * The banner's gradient follows what the item is: pink for a chat agent,
 * orange for a tool agent, blue and violet for a workflow, and green and
 * yellow for a skill. The item's id picks the variant within its family.
 */
export const Families: Story = {
  args: { art, icon: swatch, name: "x", blurb: "" },
  render: () => (
    <div className="flex w-[560px] max-w-[calc(100vw-3rem)] flex-col gap-2">
      {(
        [
          ["agent-chat", "Chat agent", "Talked to. Always pink."],
          ["agent-tool", "Tool agent", "Reached for. Always orange."],
          ["workflow", "Workflow", "Infrastructure. Blue and violet."],
          ["skill", "Skill", "One closed capability. Green and yellow."],
        ] as const
      ).map(([family, name, blurb]) => (
        <LibraryCard
          key={family}
          art={cardArt("story-card", family, "banner")}
          icon={swatch}
          name={name}
          blurb={blurb}
          blurbLines={2}
          trayLeading="you"
        />
      ))}
    </div>
  ),
};

/** A category passed to `cardArt` adds a glow in its own hue over the same gradient, one per department. */
export const Categories: Story = {
  args: { art, icon: swatch, name: "x", blurb: "" },
  render: () => (
    <div className="flex w-[560px] max-w-[calc(100vw-3rem)] flex-col gap-2">
      {CARD_CATEGORIES.map((category) => (
        <LibraryCard
          key={category}
          art={cardArt("story-card", "workflow", "banner", category)}
          icon={swatch}
          name={CATEGORY_LABEL[category]}
          blurb="Same family, same gradient. Only the glow changes."
          blurbLines={2}
          trayLeading="you"
        />
      ))}
    </div>
  ),
};

/**
 * `connectors` with `ConnectorMarks`: no mark, a wrench for built-in tools,
 * one provider's logo, three logos and a count for the rest, and marks beside
 * a long name, which truncates to make room for them.
 */
export const ConnectorStates: Story = {
  args: { art, icon: swatch, name: "x", blurb: "" },
  render: () => (
    <div className="flex w-[300px] max-w-[calc(100vw-3rem)] flex-col gap-2">
      {(
        [
          ["Policy Answerer", [], false, "Reaches nothing - no mark at all"],
          ["Knowledge Crawler", [], true, "Built-ins only - the generic wrench"],
          ["Repo Janitor", ["github"], true, "One connector - its own logo"],
          [
            "Workspace Operator",
            ["gmail", "google_calendar", "google_drive", "slack"],
            true,
            "Past the cap - three logos and a +N",
          ],
          [
            "Incident Postmortem Drafter",
            ["slack", "github"],
            true,
            "A name long enough to give way to them",
          ],
        ] as const
      ).map(([name, providers, toolAgent, note]) => (
        <LibraryCard
          key={name}
          art={cardArt(name, toolAgent ? "agent-tool" : "agent-chat", "banner")}
          icon={swatch}
          name={name}
          connectors={
            providers.length > 0 || toolAgent ? (
              <ConnectorMarks providers={[...providers]} showToolMark={toolAgent} />
            ) : null
          }
          headerTrailing={
            <span className="pointer-events-auto -my-1 -mr-1.5 flex size-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--text-muted)]">
              ···
            </span>
          }
          blurb={note}
          blurbLines={2}
          trayLeading="you"
        />
      ))}
    </div>
  ),
};
