import type { Meta, StoryObj } from "@storybook/react-vite";

import { HomeHeader } from "./home-header";
import { STORY_STEPS } from "./home-story-fixtures";

const meta = {
  title: "Features/Home/HomeHeader",
  component: HomeHeader,
  args: {
    mode: "build",
    steps: STORY_STEPS.map((step) => ({ ...step, done: true })),
    requiredDoneCount: 2,
    requiredCount: 2,
    waitingAgentName: null,
    firstReadyAgentId: "a-contract",
    documentCount: 24,
    firstName: "Dana",
    hour: 9,
    readyAgentCount: 3,
    workflowCount: 3,
    attentionCount: 2,
    onOpenAttention: () => {},
  },
  decorators: [
    (Story) => (
      <div className="w-[960px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HomeHeader>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Set up: a greeting, what is ready, and what needs you. */
export const Build: Story = {};

/** Still setting up: one required step left, with a card for each step. */
export const Onboarding: Story = { args: { mode: "onboarding", steps: STORY_STEPS, requiredDoneCount: 1, attentionCount: 0 } };

/** Waiting for the first agent to be ready. */
export const WaitingForAgent: Story = {
  args: { mode: "onboarding", steps: STORY_STEPS, requiredDoneCount: 1, readyAgentCount: 0, waitingAgentName: "Contract Analyst", firstReadyAgentId: null },
};

/** A first visit, before the viewer's time zone is known. */
export const FirstVisit: Story = { args: { hour: null, firstName: null, greetingOnly: true } };
