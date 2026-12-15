import type { Meta, StoryObj } from "@storybook/react-vite";

import { DataroomConnectorPanel } from "./dataroom-connector-panel";
import { STORY_CONNECTORS } from "./dataroom-story-fixtures";

const meta = {
  title: "Features/Dataroom/ConnectorPanel",
  component: DataroomConnectorPanel,
  args: {
    open: true,
    onClose: () => {},
    connectors: STORY_CONNECTORS,
    onConnect: () => {},
    onConnectS3: () => {},
    onDisconnect: () => {},
  },
  decorators: [
    (Story) => (
      <div className="flex h-[760px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DataroomConnectorPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The right-hand panel listing the sources a dataroom can import from, on the height the page gives it. */
export const Default: Story = {};
