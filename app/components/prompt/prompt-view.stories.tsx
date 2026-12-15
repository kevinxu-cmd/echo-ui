import type { Meta, StoryObj } from "@storybook/react-vite";

import { PromptMarkdown, PromptView } from "./prompt-view";

const PROMPT = `# Role
You review commercial contracts for the legal team.

## How to answer
1. Quote the clause you rely on, with its section number.
2. Flag anything outside our standard terms.
3. Say when a question needs a lawyer.

## Never
- Give a view on whether to sign.
- Guess at a clause you cannot find; say it is missing.

Use \`{{contract_name}}\` when you refer to the contract.`;

const meta = {
  title: "Features/Prompt/PromptView",
  component: PromptView,
  args: { prompt: PROMPT },
  decorators: [
    (Story) => (
      <div className="w-[560px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PromptView>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A prompt as a formatted document; the code button shows its source. */
export const Formatted: Story = {};

/** The same prompt as its source. */
export const Source: Story = { args: { mode: "source" } };

/** Just the markdown, inheriting its color from wherever it sits. */
export const Markdown: Story = {
  render: () => (
    <div className="text-[var(--text-secondary)]">
      <PromptMarkdown text={PROMPT} />
    </div>
  ),
};
