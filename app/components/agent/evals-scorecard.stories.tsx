import type { Meta, StoryObj } from "@storybook/react-vite";

import type { GoldenCase } from "~/utils/golden-cases";
import { EvalsScorecard } from "./evals-scorecard";

const goldenCase = (id: string, score: number): GoldenCase => ({
  id,
  prompt: "Summarize the indemnity clause in plain language.",
  referenceAnswer: "The vendor covers losses caused by its own breach, capped at fees paid.",
  result: {
    agentResponse: "The vendor pays for losses it causes, up to what you paid them.",
    alignment: score,
    coherence: score,
    relevance: score,
  },
});

const GOLDEN_CASES = [goldenCase("a", 91), goldenCase("b", 77), goldenCase("c", 68)];

const meta = {
  title: "Features/Agent/EvalsScorecard",
  component: EvalsScorecard,
  args: {
    cachedScores: { clarityAndStructure: 86, linguisticQuality: 78, fairness: 64 },
    onRunPromptEval: () => {},
    runAll: { onClick: () => {}, busy: false },
  },
  argTypes: {
    onRunPromptEval: { control: false },
    runAll: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="w-[520px] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EvalsScorecard>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * An agent scored both ways: the overall score averages the prompt eval and
 * the golden cases, and the dimension scores break down the prompt eval. Click
 * Evals to collapse the card to the overall score.
 */
export const PromptAndGolden: Story = {
  name: "Prompt eval and golden cases",
  render: () => (
    <EvalsScorecard
      cachedScores={{ clarityAndStructure: 86, linguisticQuality: 78, fairness: 64 }}
      goldenCases={GOLDEN_CASES}
      onRunPromptEval={() => {}}
      runAll={{ onClick: () => {}, busy: false }}
    />
  ),
};

/**
 * Only the prompt eval has run, so the overall score is a weighted average of
 * clarity and structure, linguistic quality, and fairness.
 */
export const PromptEvalOnly: Story = {
  name: "Prompt eval only",
};

/** Only golden cases have run, so the overall score is their average, with no dimension scores to show. */
export const GoldenCasesOnly: Story = {
  name: "Golden cases only",
  args: { cachedScores: null, goldenCases: GOLDEN_CASES },
};

/**
 * Before any eval has run, the card starts collapsed. Click Evals to expand it:
 * the score ring is empty, with a prompt to run an eval.
 */
export const NoScoresYet: Story = {
  name: "No scores yet",
  args: { cachedScores: null },
};

/** An agent that scores poorly: every score is below 60, so the ring and the dimension scores show red. */
export const LowScores: Story = {
  name: "Low scores",
  args: { cachedScores: { clarityAndStructure: 41, linguisticQuality: 52, fairness: 38 } },
};

/** While evals run, the header shows Running, and both run buttons show a spinner and are disabled. */
export const Running: Story = {
  args: { promptEvalBusy: true, runAll: { onClick: () => {}, busy: true } },
};

/**
 * An agent without a system prompt has nothing to evaluate, so Run all is
 * disabled, and so is Evaluate prompt when you expand the card.
 */
export const PromptEvalDisabled: Story = {
  name: "Nothing to evaluate",
  args: {
    cachedScores: null,
    promptEvalDisabled: true,
    runAll: { onClick: () => {}, busy: false, disabled: true },
  },
};

/** Someone who cannot edit the agent, such as anyone viewing a published agent, sees the scores without the run buttons. */
export const ReadOnly: Story = {
  name: "Read-only",
  args: { readOnly: true },
};

// The meta's args with Storybook controls. The docs show the same state as
// PromptEvalOnly, so they leave it out.
export const Playground: Story = {
  tags: ["!docs"],
};
