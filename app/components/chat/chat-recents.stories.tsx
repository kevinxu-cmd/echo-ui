import type { Meta, StoryObj } from "@storybook/react-vite";

import { ChatRecents } from "./chat-recents";
import type { ChatRecentRow } from "~/lib/chat-recents";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();

function row(over: Partial<ChatRecentRow> & Pick<ChatRecentRow, "id">): ChatRecentRow {
  return {
    title: "Ticket 8841 escalation",
    agentName: "Support Triage",
    iconName: "Headset",
    color: "#3b76f6",
    updatedAt: NOW,
    ...over,
  };
}

const SIX: ChatRecentRow[] = [
  row({ id: "c1" }),
  row({ id: "c2", title: "Acme MSA redline", agentName: "Contract Review", iconName: "Scale", color: "#0d9488" }),
  row({ id: "c3", title: "Q3 renewal risk", agentName: "Renewals", iconName: "TrendingUp", color: "#db2777", updatedAt: NOW - 2 * DAY }),
  row({ id: "c4", title: null, agentName: null, iconName: null, color: null, updatedAt: NOW - 5 * DAY }),
  row({ id: "c5", title: "Vendor security questionnaire", agentName: "Security", iconName: "Shield", color: "#f59e0b", updatedAt: NOW - 9 * DAY }),
  row({ id: "c6", title: "Payroll anomaly triage", agentName: "Finance", iconName: "Banknote", color: "#2563eb", updatedAt: NOW - 30 * DAY }),
];

const meta = {
  title: "Features/Chat/ChatRecents",
  component: ChatRecents,
  args: { rows: SIX, onSeeAll: () => {}, shortcutHint: "⌘K" },
  decorators: [
    (Story) => (
      <div className="w-full max-w-[860px] bg-[var(--bg-primary)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChatRecents>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * Six recent chats. A time from today reads as a clock time, and anything older
 * as a date. A chat whose agent was deleted says so, and an untitled chat reads
 * Untitled.
 */
export const Playground: Story = { name: "Default" };

/** A reader with a single chat. */
export const SingleRow: Story = {
  name: "One chat",
  args: { rows: [row({ id: "c1" })] },
};

/** No chats yet: the header stays, so See all chats is still reachable. */
export const Empty: Story = {
  args: { rows: [] },
};

/** A long title truncates to fit the list's width (at most 764px), while the agent and time never shrink. */
export const LongTitles: Story = {
  args: {
    rows: SIX.map((r, i) => ({
      ...r,
      title: `${r.title ?? "Untitled"} - a deliberately overlong thread name that has to truncate somewhere around here (${i + 1})`,
    })),
  },
};
