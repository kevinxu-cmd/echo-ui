import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "~/components/ui/atoms/button";
import { Card } from "~/components/ui/molecules/card";
import { Tag } from "./agent-tag";
import { AlignmentAnchorPanel } from "./alignment-anchor-panel";

const ANCHORS = [
  "indemnity", "liability", "warranty", "termination", "renewal", "assignment",
  "confidentiality", "jurisdiction", "arbitration", "severability", "counterparts",
  "notices", "amendment", "waiver", "survival", "audit", "insurance", "subcontractor",
  "escrow", "novation",
];

// Stand-ins for the anchor field and the suggestions the agent settings page
// passes in: the panel lays out whatever it is given.
function AnchorChips({ count, readOnly = false }: { count: number; readOnly?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {ANCHORS.slice(0, count).map((word) => (
        <Tag key={word} label={word} size="sm" onRemove={readOnly ? undefined : () => {}} />
      ))}
    </div>
  );
}

function AnchorSuggestions({ words }: { words: string[] }) {
  return (
    <Card padding="none" className="shrink-0 rounded-[10px] border-[var(--border-subtle)] p-2">
      <div className="mb-1.5 flex items-center justify-between">
        <p className="text-small font-medium text-[var(--text-secondary)]">Suggestions</p>
        <Button variant="secondary" size="xs">
          Apply all
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {words.map((word) => (
          <Button key={word} variant="outline" size="xs" shape="round">
            {word}
          </Button>
        ))}
      </div>
    </Card>
  );
}

const meta = {
  title: "Features/Agent/AlignmentAnchorPanel",
  component: AlignmentAnchorPanel,
  args: {
    readOnly: false,
    count: 20,
    minAnchors: 20,
    renderGenerateBar: () => <Button variant="outline" size="sm">Generate options</Button>,
    renderChips: () => <AnchorChips count={20} />,
  },
  argTypes: {
    renderGenerateBar: { control: false },
    renderChips: { control: false },
    error: { control: false },
    suggestions: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="flex h-[360px] w-[440px] max-w-full flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AlignmentAnchorPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * An agent with the 20 alignment anchors it needs before it can be published,
 * so the count beside the title turns green. Generate options in the header
 * suggests more terms.
 */
export const ThresholdMet: Story = {
  name: "Enough anchors to publish",
};

/** With fewer than 20 anchors, the count turns amber, and the agent cannot be published until you add more. */
export const BelowThreshold: Story = {
  name: "Too few anchors",
  args: {
    count: 8,
    renderChips: () => <AnchorChips count={8} />,
  },
};

/**
 * After you click Generate options, suggested terms appear below the anchors.
 * Click a term to add it, or Apply all to add every one.
 */
export const WithSuggestions: Story = {
  name: "With suggestions",
  args: {
    count: 14,
    renderChips: () => <AnchorChips count={14} />,
    suggestions: <AnchorSuggestions words={["sublicense", "exclusivity", "non-solicitation"]} />,
  },
};

/** When suggestions cannot be generated, the reason appears below the anchors. */
export const WithError: Story = {
  name: "With an error",
  args: {
    count: 12,
    renderChips: () => <AnchorChips count={12} />,
    error: <p className="text-small text-[var(--accent-red)]">Could not generate options. Try again.</p>,
  },
};

/**
 * Someone who cannot edit the agent sees its anchors without the Generate
 * options button, and cannot add or remove them.
 */
export const ReadOnly: Story = {
  name: "Read-only",
  args: {
    readOnly: true,
    renderChips: () => <AnchorChips count={20} readOnly />,
  },
};

// A new agent with no anchors: the same amber count as BelowThreshold, so the
// docs leave it out.
export const Empty: Story = {
  tags: ["!docs"],
  args: {
    count: 0,
    renderChips: () => (
      <p className="text-small text-[var(--text-muted)]">No anchors yet.</p>
    ),
  },
};
