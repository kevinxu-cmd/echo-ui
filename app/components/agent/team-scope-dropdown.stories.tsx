import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { TeamScopeDropdown } from "./team-scope-dropdown";

const TEAMS = [
  { teamId: "t-legal", name: "Legal Ops" },
  { teamId: "t-revops", name: "Revenue Operations" },
  { teamId: "t-support", name: "Customer Support" },
  { teamId: "t-growth", name: "Growth Marketing" },
];

const meta = {
  title: "Features/Agent/TeamScopeDropdown",
  component: TeamScopeDropdown,
  args: {
    teams: TEAMS,
    selectedIds: ["t-legal"],
    required: false,
    disabled: false,
    compact: false,
    onChange: () => {},
  },
  argTypes: { onChange: { control: false } },
  decorators: [
    (Story) => (
      <div className="w-[320px] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TeamScopeDropdown>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Click the field to open the list of teams, and check the teams to choose. The field sums up the choice. */
export const Default: Story = {
  parameters: { docs: { story: { height: 216 } } },
  render: function ChooseTeams() {
    const [teamIds, setTeamIds] = useState(["t-legal"]);
    return <TeamScopeDropdown teams={TEAMS} selectedIds={teamIds} onChange={setTeamIds} />;
  },
};

/** The field names one or two chosen teams, and counts three or more. */
export const SummaryLabels: Story = {
  name: "Summary of the choice",
  parameters: { docs: { story: { height: 360 } } },
  render: () => (
    <div className="flex flex-col gap-3">
      <TeamScopeDropdown teams={TEAMS} selectedIds={[]} onChange={() => {}} />
      <TeamScopeDropdown teams={TEAMS} selectedIds={["t-legal"]} onChange={() => {}} />
      <TeamScopeDropdown teams={TEAMS} selectedIds={["t-legal", "t-revops"]} onChange={() => {}} />
      <TeamScopeDropdown
        teams={TEAMS}
        selectedIds={["t-legal", "t-revops", "t-support"]}
        onChange={() => {}}
      />
    </div>
  ),
};

/** A hint above the field explains the choice. A required field with no team chosen shows a red asterisk. */
export const WithHint: Story = {
  name: "Required, with a hint",
  parameters: { docs: { story: { height: 232 } } },
  args: {
    selectedIds: [],
    required: true,
    hint: "Required: members of these teams can use the agent.",
  },
};

/** The compact size, 32 pixels tall, for dense forms such as a workflow's overview panel. */
export const Compact: Story = {
  parameters: { docs: { story: { height: 200 } } },
  args: { compact: true },
};

/** Disabled for someone who cannot change who can see the agent. */
export const Disabled: Story = {
  args: { disabled: true },
};

/** With no teams to choose from, the field says so and cannot be opened. */
export const NoTeams: Story = {
  name: "No teams",
  args: { teams: [], selectedIds: [] },
};
