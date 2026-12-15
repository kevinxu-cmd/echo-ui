import type { Meta, StoryObj } from "@storybook/react-vite";

import { HomeHeader } from "./home-header";
import { HomeSetupSpotlight } from "./home-setup-spotlight";
import { STORY_STEPS } from "./home-story-fixtures";

const meta = {
  title: "Features/Home/HomeSetupSpotlight",
  component: HomeSetupSpotlight,
  args: { steps: STORY_STEPS, firstReadyAgentId: "a-contract" },
  parameters: { docs: { story: { height: 420 } } },
} satisfies Meta<typeof HomeSetupSpotlight>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Lights up the next required setup card on the home page, with a note on what to do there. */
export const Default: Story = {
  render: (args) => (
    <div className="w-[960px]">
      <HomeHeader
        mode="onboarding"
        steps={args.steps}
        requiredDoneCount={1}
        requiredCount={2}
        waitingAgentName={null}
        firstReadyAgentId={args.firstReadyAgentId}
        documentCount={0}
        firstName="Dana"
        hour={9}
        readyAgentCount={1}
        workflowCount={0}
        attentionCount={0}
      />
      <HomeSetupSpotlight {...args} />
    </div>
  ),
};
