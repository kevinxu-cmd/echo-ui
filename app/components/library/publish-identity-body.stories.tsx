import type { Meta, StoryObj } from "@storybook/react-vite";

import { PublishIdentityBody, usePublishIdentityState, type PublishIdentity } from "./publish-identity-body";
import { REPUBLISH, SAME_NAME } from "./publish-identity-story-fixtures";

function Body({ identity }: { identity: PublishIdentity }) {
  const state = usePublishIdentityState(identity, true);
  return <PublishIdentityBody identity={identity} kind="agent" state={state} />;
}

const meta = {
  title: "Features/Library/PublishIdentityBody",
  decorators: [
    (Story) => (
      <div className="w-[520px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** Publishing v4 beside the three earlier versions: what changed, and the name to publish under. */
export const Republish: Story = { render: () => <Body identity={REPUBLISH} /> };

/** Someone else already published an agent with this name. */
export const SameName: Story = {
  render: () => <Body identity={SAME_NAME} />,
};
