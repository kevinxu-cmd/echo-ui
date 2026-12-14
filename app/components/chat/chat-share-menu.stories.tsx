import type { Meta, StoryObj } from "@storybook/react-vite";

import { ChatShareMenu } from "./chat-share-menu";

const meta = {
  title: "Features/Chat/ChatShareMenu",
  component: ChatShareMenu,
  decorators: [
    (Story) => (
      <div className="flex justify-end pr-6">
        <Story />
      </div>
    ),
  ],
  args: {
    visibility: "personal",
    teamIds: [],
    teams: [
      { teamId: "team-1", name: "Legal Ops" },
      { teamId: "team-2", name: "Deal Desk" },
      { teamId: "team-3", name: "Compliance" },
    ],
    onApply: () => {},
  },
} satisfies Meta<typeof ChatShareMenu>;
export default meta;

type Story = StoryObj<typeof meta>;

// Open on mount, for the Storybook canvas (the house convention for portal
// components). The docs leave the open-on-mount stories out: a menu that opens
// on mount pulls the reader's focus into its preview and scrolls the page. The
// docs show each state closed instead, with room to open it.
export const Open: Story = {
  tags: ["!docs"],
  args: { defaultOpen: true },
};

/**
 * A chat only its owner can see, which is how every chat starts. Click Share to
 * open the menu, choose who can see the chat, and apply it. A Personal chat can
 * also let the admins of chosen teams see it; choosing Team makes a team
 * required, so Apply stays disabled until one is picked.
 */
export const Closed: Story = {
  name: "Default",
  parameters: { docs: { story: { height: 400 } } },
};

/** A chat shared with a team. Open the menu to see the team picker, with the chat's team already chosen. */
export const TeamScope: Story = {
  name: "Shared with a team",
  parameters: { docs: { story: { height: 400 } } },
  args: { visibility: "team_level", teamIds: ["team-1"] },
};

// Team chosen but no team picked yet, so Apply is disabled. A workbench state:
// the docs reach it from Default by choosing Team.
export const TeamScopeEmpty: Story = {
  tags: ["!docs"],
  args: { visibility: "team_level", teamIds: [], defaultOpen: true },
};

/** A chat everyone in the organization can see. */
export const OrgScope: Story = {
  name: "Shared with the organization",
  parameters: { docs: { story: { height: 400 } } },
  args: { visibility: "org_level", teamIds: [] },
};

/**
 * Before the chat exists, the trigger is inert. Hover it to read why: every
 * chat starts Personal, and it can be shared once the first message is sent.
 */
export const DisabledPreChat: Story = {
  name: "Before the chat exists",
  parameters: { docs: { story: { height: 120 } } },
  args: { disabled: true },
};
