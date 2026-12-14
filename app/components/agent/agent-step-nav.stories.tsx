import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { AgentStepNav, type StepDef, type StepId } from "./agent-step-nav";

// The steps of each kind of agent's builder. Each step's content lives in
// `center` and `rightPanel`, which the nav itself never draws.
const CHAT_AGENT_STEPS: StepDef[] = [
  { id: "info", label: "Basic Info", center: null, rightPanel: null },
  { id: "prompt", label: "Prompt", center: null, rightPanel: null, publishRequired: true },
  { id: "alignment", label: "Alignment", center: null, rightPanel: null, publishRequired: true },
  { id: "evals", label: "Evals", center: null, rightPanel: null },
];

const TOOL_AGENT_STEPS: StepDef[] = [
  { id: "info", label: "Basic Info", center: null, rightPanel: null },
  { id: "prompt", label: "Prompt", center: null, rightPanel: null, publishRequired: true },
  { id: "mcp", label: "Tools", center: null, rightPanel: null, publishRequired: true },
];

const meta = {
  title: "Features/Agent/AgentStepNav",
  component: AgentStepNav,
  args: { steps: CHAT_AGENT_STEPS, activeStep: "prompt", onStepChange: () => {} },
  argTypes: {
    activeStep: { control: "inline-radio", options: CHAT_AGENT_STEPS.map((s) => s.id) },
    onStepChange: { control: false },
    steps: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="w-[600px] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AgentStepNav>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The steps of a chat agent's builder, with the current step filled. Click a
 * step to open it. A step marked Publish must be finished before you can
 * publish the agent, though you can save a draft without it.
 */
export const Default: Story = {
  render: function ChatAgentSteps() {
    const [active, setActive] = useState<StepId>("prompt");
    return <AgentStepNav steps={CHAT_AGENT_STEPS} activeStep={active} onStepChange={setActive} />;
  },
};

/** A tool agent's builder has three steps, ending with the tools it can use. The steps share the row evenly. */
export const ToolAgent: Story = {
  render: function ToolAgentSteps() {
    const [active, setActive] = useState<StepId>("mcp");
    return <AgentStepNav steps={TOOL_AGENT_STEPS} activeStep={active} onStepChange={setActive} />;
  },
};

/** In a narrow row, labels truncate. Hover a step to read its full label. */
export const Narrow: Story = {
  name: "In a narrow row",
  render: function NarrowSteps() {
    const [active, setActive] = useState<StepId>("prompt");
    return (
      <div className="w-[360px]">
        <AgentStepNav steps={CHAT_AGENT_STEPS} activeStep={active} onStepChange={setActive} />
      </div>
    );
  },
};

// Each step active in turn, so the filled and quiet treatments sit side by
// side on the Storybook canvas. Default shows the same states on a click.
export const EveryStepActive: Story = {
  tags: ["!docs"],
  render: (args) => (
    <div className="flex flex-col gap-3">
      {CHAT_AGENT_STEPS.map((step) => (
        <AgentStepNav {...args} key={step.id} activeStep={step.id} onStepChange={() => {}} />
      ))}
    </div>
  ),
};

// Without `publishRequired`, no step carries the publish hint. The product
// always marks the steps publishing needs, so this is for the canvas only.
export const NoPublishHints: Story = {
  tags: ["!docs"],
  args: { steps: CHAT_AGENT_STEPS.map((s) => ({ ...s, publishRequired: false })) },
};
