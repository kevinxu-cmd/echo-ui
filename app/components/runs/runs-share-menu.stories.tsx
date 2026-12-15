import type { Meta, StoryObj } from "@storybook/react-vite";

import { RunsShareMenu } from "./runs-share-menu";

const meta = {
  title: "Features/Runs/RunsShareMenu",
  component: RunsShareMenu,
  args: {
    workflow: {
      id: "wf-1",
      name: "Invoice intake",
      visibility: "team_level",
      teamIds: ["t1"],
      canWrite: true,
      sourceDraftId: "d-1",
    },
    teams: [
      { teamId: "t1", name: "Finance" },
      { teamId: "t2", name: "Operations" },
    ],
    onOpenEditor: () => {},
  },
  parameters: { docs: { story: { height: 320 } } },
} satisfies Meta<typeof RunsShareMenu>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Share on the Runs page: click it to choose who can run the workflow. */
export const Default: Story = {};

/** A workflow you can only run, not change. */
export const ReadOnly: Story = {
  args: { workflow: { id: "wf-2", name: "Vendor onboarding", visibility: "org_level", teamIds: [], canWrite: false, sourceDraftId: null } },
};
