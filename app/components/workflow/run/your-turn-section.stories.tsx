import { FileUp, UserCheck } from "lucide-react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { YourTurnSection } from "./your-turn-section";

const meta = {
  title: "Features/Workflow/Run/YourTurnSection",
  component: YourTurnSection,
  args: {
    tone: "yellow",
    icon: <UserCheck className="size-4" aria-hidden />,
    title: "Approve refund",
    kind: "Approval",
    children: <p className="text-small text-[var(--text-secondary)]">Refund $120 for order 8812, placed 12 days ago.</p>,
  },
  decorators: [
    (Story) => (
      <div className="w-[380px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof YourTurnSection>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The step a run waits on: its name, a Your turn pill, and what the person needs to see. */
export const Approval: Story = {};

/** A step waiting for a file. */
export const Upload: Story = {
  args: {
    tone: "blue",
    icon: <FileUp className="size-4" aria-hidden />,
    title: "Add the invoice",
    kind: "File upload",
    children: <p className="text-small text-[var(--text-secondary)]">Upload the supplier's PDF to continue.</p>,
  },
};

/** Someone else's turn: the viewer can watch but not decide. */
export const Watching: Story = { args: { yours: false } };
