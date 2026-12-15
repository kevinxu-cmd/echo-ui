import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { LogsScopeChips } from "./logs-scope-chips";

const CHIPS = [
  { value: "", label: "All", color: null },
  { value: "aligned", label: "Aligned", color: "var(--accent-green)" },
  { value: "drifting", label: "Drifting", color: "var(--accent-dark-yellow)" },
  { value: "severe", label: "Severe drift", color: "var(--accent-red)" },
];

function Chips() {
  const [active, setActive] = useState("drifting");
  return <LogsScopeChips chips={CHIPS} active={active} onChange={setActive} ariaLabel="Chat state" />;
}

const meta = {
  title: "Features/Logs/LogsScopeChips",
  component: LogsScopeChips,
  args: { chips: CHIPS, active: "", onChange: () => {}, ariaLabel: "Chat state" },
} satisfies Meta<typeof LogsScopeChips>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Chips that narrow a list to one state; the pressed one is active. */
export const Default: Story = { render: () => <Chips /> };
