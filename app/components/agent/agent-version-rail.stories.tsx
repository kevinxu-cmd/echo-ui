import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { AgentVersionRail } from "./agent-version-rail";
import { STORY_DRAFTS as DRAFTS, STORY_VERSIONS as VERSIONS } from "./agent-version-story-fixtures";

const meta = {
  title: "Features/Agent/AgentVersionRail",
  component: AgentVersionRail,
  args: {
    versions: VERSIONS,
    drafts: DRAFTS,
    pageState: "published-view",
    selectedVersion: null,
    onSelectVersion: () => {},
    onEdit: () => {},
  },
  argTypes: {
    pageState: { control: "inline-radio", options: ["published-view", "draft-editor"] },
    onSelectVersion: { control: false },
    onEdit: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="w-[288px] rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-2">
        <Story />
      </div>
    ),
  ],
  render: function VersionRail(args) {
    const [selected, setSelected] = useState<number | null>(args.selectedVersion);
    return <AgentVersionRail {...args} selectedVersion={selected} onSelectVersion={setSelected} />;
  },
} satisfies Meta<typeof AgentVersionRail>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * On a published agent's page, the rail lists the drafts in progress, then the
 * published versions, newest first, and scrolls when the list is long. Click a
 * version to select it, and hover a past version to edit it as a new draft.
 */
export const PublishedView: Story = {
  args: { drafts: [DRAFTS[1]!] },
};

/**
 * In the draft editor, your own draft is pinned at the top, and everyone
 * else's drafts collapse into a single line at the end of the list. Click it
 * to expand them.
 */
export const DraftEditor: Story = {
  args: { pageState: "draft-editor" },
};

/** A newly published agent, with one version and no drafts. */
export const SingleVersion: Story = {
  args: { versions: [VERSIONS[3]!], drafts: [] },
};

// No published versions: the ladder's heading shows with nothing under it.
// Not a state the published page reaches, so the docs leave it out.
export const DraftsOnly: Story = {
  tags: ["!docs"],
  args: { versions: [] },
};

/** Past three drafts, the rest collapse into a count that points to the Drafts tab. */
export const ManyDrafts: Story = {
  name: "More than three drafts",
  args: {
    drafts: [
      ...DRAFTS,
      { id: "d4", name: "Shorter summaries", basedOnVersion: 2, editedLabel: "edited 5d ago", visibility: "team", mine: false },
      { id: "d5", name: "APAC terms", basedOnVersion: 2, editedLabel: "edited 1w ago", visibility: "org", mine: false },
      { id: "d6", name: "Experiment: no redlines", basedOnVersion: 1, editedLabel: "edited 2w ago", visibility: "personal", mine: false },
    ],
  },
};
