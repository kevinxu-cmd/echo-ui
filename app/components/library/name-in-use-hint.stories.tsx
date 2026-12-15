import type { Meta, StoryObj } from "@storybook/react-vite";

import { NameInUseHint } from "./name-in-use-hint";

const meta = {
  title: "Features/Library/NameInUseHint",
  component: NameInUseHint,
  args: {
    kind: "agent",
    ownedByUser: false,
    publisher: "Mei Lin",
    publishedAt: Date.UTC(2026, 10, 10),
    href: "#agent-x9",
  },
  decorators: [
    (Story) => (
      <div className="w-[420px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof NameInUseHint>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Someone else published an agent with this name: who and when, with a link. */
export const SomeoneElse: Story = {};

/** You published a workflow with this name earlier. */
export const Yours: Story = { args: { kind: "workflow", ownedByUser: true, publisher: null } };
