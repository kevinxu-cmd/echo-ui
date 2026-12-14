import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";

import { VersionBadge, VersionList, VersionPopover, type VersionListRow } from "./version-list";

const NOV_13 = (hour: number, minute: number) => Date.UTC(2026, 10, 13, hour, minute);

const ROWS: VersionListRow[] = [
  {
    id: "a3",
    label: "v3",
    publishedAt: NOV_13(16, 2),
    publisher: "you",
    model: "gemini/gemini-3.1-pro",
    tools: ["gmail.send", "pdf.read", "web_search", "google_maps.search"],
    changes: [{ kind: "model", from: "gemini/gemini-3.1-flash-lite", to: "gemini/gemini-3.1-pro" }, { kind: "toolsAdded", tools: ["gmail.send"] }],
    usage: "12 chats",
    href: "#a3",
  },
  {
    id: "a2",
    label: "v2",
    publishedAt: NOV_13(14, 41),
    publisher: "you",
    model: "gemini/gemini-3.1-flash-lite",
    tools: ["pdf.read", "web_search", "google_maps.search"],
    changes: [{ kind: "prompt", added: 212, removed: 40 }],
    usage: "1,204 chats",
    href: "#a2",
  },
  {
    id: "a1",
    label: "v1",
    publishedAt: NOV_13(11, 15),
    publisher: "you",
    model: "gemini/gemini-3.1-flash-lite",
    tools: ["pdf.read", "web_search", "google_maps.search"],
    changes: null,
    usage: "86 chats",
    href: "#a1",
  },
];

const ALSO_CALLED: VersionListRow[] = [
  {
    id: "x9",
    label: null,
    publishedAt: Date.UTC(2026, 10, 10, 9, 0),
    publisher: "Mei Lin",
    model: "anthropic/claude-sonnet-4.5",
    tools: ["gmail.send", "web_search"],
    usage: "40 chats",
    href: "#x9",
  },
];

const meta = {
  title: "Features/Library/VersionList",
  component: VersionList,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="w-fit rounded-lg bg-[var(--bg-primary)] shadow-elevation-2">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
  args: { draftName: "Booking Advice Drafter", rows: ROWS, currentId: "a3", alsoCalled: ALSO_CALLED },
  // These stories mount their own router.
  parameters: { router: false },
} satisfies Meta<typeof VersionList>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Opened from a library card's version badge. */
export const FromLibrary: Story = {};

/** Opened from an editor's version chip: the draft being edited sits on top. */
export const FromEditor: Story = {
  args: { currentId: null, draft: { label: "v4", editedSince: "v3", published: false } },
};

/** A workflow before the API returns version labels: rows read by publish time. */
export const WithoutLabels: Story = {
  args: {
    draftName: "Invoice Intake",
    rows: ROWS.slice(0, 2).map((row) => ({ ...row, label: null, model: "Weekdays 7:00 AM", changes: null, usage: "12 runs" })),
    alsoCalled: [],
  },
};

/** The badge itself, as it sits after a card's name. */
export const Badge: Story = {
  render: (args) => <VersionPopover {...args} trigger={<VersionBadge label="v3" />} />,
};
