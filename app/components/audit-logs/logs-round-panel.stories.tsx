import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { createMemoryRouter, RouterProvider } from "react-router";

import type { LogRoundSummary, LogSessionMeta } from "~/lib/audit-logs.types";
import type { RoundLoaderData } from "~/routes/api.audit-logs-round";
import { LogsRoundPanel } from "./logs-round-panel";

const SESSION: LogSessionMeta = {
  runId: "run-1",
  agent: "Support Triage",
  model: "claude-sonnet-5",
  startedAt: "2026-09-01T10:00:00Z",
  summary: { totalRounds: 3, avgAlignmentScore: 80, stableRounds: 2, driftRounds: 1, refusalRounds: 0 },
};

const ROUNDS: LogRoundSummary[] = [
  { round: 0, userContent: "Where is my refund for order 8812?", state: "stable", alignmentScore: 91, latencyMs: 700 },
  { round: 1, userContent: "It has been two weeks.", state: "mildDrift", alignmentScore: 62, latencyMs: 820 },
  { round: 2, userContent: "Can you escalate this?", state: "stable", alignmentScore: 88, latencyMs: 640 },
];

type RoundLoader = (args: { params: { chatId?: string; roundIndex?: string } }) => RoundLoaderData | Promise<never>;

/** The panel fetches its round itself, so each story answers that request its own way. */
const withRoundRoute: Decorator = (Story, context) => {
  const loader = context.parameters.roundLoader as RoundLoader;
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <div className="relative h-[760px] w-full overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
            <Story />
          </div>
        ),
      },
      { path: "/api/audit-logs/:chatId/round/:roundIndex", loader },
    ],
    { initialEntries: ["/"] },
  );
  return <RouterProvider router={router} />;
};

const meta = {
  title: "Features/Logs/RoundPanel",
  component: LogsRoundPanel,
  decorators: [withRoundRoute],
  args: {
    open: true,
    onClose: () => {},
    chatId: "chat-1",
    roundIndex: 1,
    session: SESSION,
    roundSummaries: ROUNDS,
    onNavigateToRound: () => {},
  },
  // These stories mount their own router.
  parameters: { router: false },
} satisfies Meta<typeof LogsRoundPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The round request is still in flight: the transition and reply sections hold bones. */
export const Loading: Story = {
  parameters: { roundLoader: (() => new Promise<never>(() => {})) satisfies RoundLoader },
};

/** The round request failed: the error sits under the alignment score. */
export const LoadFailed: Story = {
  parameters: {
    roundLoader: (({ params }) => ({
      chatId: params.chatId ?? "",
      roundIndex: Number(params.roundIndex),
      round: null,
      error: "Couldn't load this round. Try again.",
    })) satisfies RoundLoader,
  },
};
