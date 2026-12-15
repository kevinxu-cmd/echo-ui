import type { Meta, StoryObj } from "@storybook/react-vite";

import { PREVIEW_H, PREVIEW_W } from "./home-core";
import SetupStepPreviewStage from "./home-setup-previews";

const meta = {
  title: "Features/Home/SetupStepPreviewStage",
  component: SetupStepPreviewStage,
  args: { step: "create-agent" },
} satisfies Meta<typeof SetupStepPreviewStage>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The little screenshot each setup card shows, drawn from the real components. */
export const AllSteps: Story = {
  render: () => (
    <div className="flex gap-4">
      {(["create-agent", "add-knowledge", "run-task", "build-workflow"] as const).map((step) => (
        <div
          key={step}
          className="relative overflow-hidden rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
          style={{ width: PREVIEW_W, height: PREVIEW_H }}
          inert
        >
          <SetupStepPreviewStage step={step} />
        </div>
      ))}
    </div>
  ),
};
