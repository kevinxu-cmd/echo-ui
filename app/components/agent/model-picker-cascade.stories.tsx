import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { ModelPickerCascade } from "./model-picker-cascade";

const MODELS = [
  { id: "claude-opus-5", label: "Claude Opus 5", provider: "anthropic" },
  { id: "claude-sonnet-5", label: "Claude Sonnet 5", provider: "anthropic" },
  { id: "claude-haiku-4-5", label: "Claude Haiku 4.5", provider: "anthropic" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", provider: "google" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", provider: "google" },
  { id: "mistral-large", label: "Mistral Large", provider: "mistral" },
  { id: "deepseek-v3", label: "DeepSeek V3", provider: "deepseek" },
  { id: "grok-4", label: "Grok 4", provider: "xai" },
  { id: "llama-4-maverick", label: "Llama 4 Maverick", provider: "meta" },
  { id: "sonar-pro", label: "Sonar Pro", provider: "perplexity" },
];

const meta = {
  title: "Features/Agent/ModelPickerCascade",
  component: ModelPickerCascade,
  args: {
    models: MODELS,
    selectedModelId: "claude-opus-5",
    disabled: false,
    onSelect: () => {},
  },
  argTypes: { onSelect: { control: false } },
  decorators: [
    (Story) => (
      <div className="w-[320px] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ModelPickerCascade>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * Click the field to open the list of providers, and hover one to see its
 * models. Click a model to choose it, or click a provider to choose its first
 * model.
 */
export const Default: Story = {
  parameters: { docs: { story: { height: 296 } } },
  render: function PickModel() {
    const [modelId, setModelId] = useState("claude-opus-5");
    return (
      <ModelPickerCascade models={MODELS} selectedModelId={modelId} onSelect={(id) => setModelId(id)} />
    );
  },
};

/**
 * A saved model that is no longer on offer shows its id with a warning icon,
 * in a field with a red border. Hover the field to read why, and open it to
 * choose another model.
 */
export const UnavailableModel: Story = {
  name: "Model no longer available",
  parameters: { docs: { story: { height: 296 } } },
  args: { selectedModelId: "claude-opus-4" },
};

/** A provider with no logo shows the first two letters of its name instead. */
export const UnknownProvider: Story = {
  name: "Provider without a logo",
  parameters: { docs: { story: { height: 320 } } },
  args: {
    models: [...MODELS, { id: "command-a", label: "Command A", provider: "cohere" }],
    selectedModelId: "command-a",
  },
};

/** Disabled for someone who cannot edit the agent: the field is dimmed and does not open. */
export const Disabled: Story = {
  args: { disabled: true },
};

// No model chosen yet: an empty field, otherwise the same as Default.
export const Unselected: Story = {
  tags: ["!docs"],
  args: { selectedModelId: "" },
};

// No models to offer: the field is empty, and it opens an empty list. An edge
// state for the Storybook canvas only.
export const NoModels: Story = {
  tags: ["!docs"],
  args: { models: [], selectedModelId: "" },
};
