import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { AgentIconPicker } from "./agent-icon-picker";

function PickerDemo({ disabled = false }: { disabled?: boolean }) {
  const [iconName, setIconName] = useState("Scale");
  const [color, setColor] = useState("#0d9488");
  return (
    <div className="flex items-center gap-3">
      <AgentIconPicker
        iconName={iconName}
        color={color}
        onIconChange={setIconName}
        onColorChange={setColor}
        disabled={disabled}
      />
      <p className="text-small text-[var(--text-muted)]" data-testid="picked">
        {iconName} {color}
      </p>
    </div>
  );
}

const meta = {
  title: "Features/Agent/AgentIconPicker",
  component: PickerDemo,
} satisfies Meta<typeof PickerDemo>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Click the glyph to open the icon and colour panel. */
export const Default: Story = {};

export const Disabled: Story = { args: { disabled: true } };
