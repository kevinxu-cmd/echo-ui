import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Switch, SwitchTrack } from "./switch";

const meta = {
  title: "Atoms/Switch",
  component: Switch,
  args: { on: true, ariaLabel: "Notifications", onChange: () => {} },
} satisfies Meta<typeof Switch>;
export default meta;

type Story = StoryObj<typeof meta>;

/** On: the track fills with the accent orange. */
export const On: Story = {};

/** Off: the knob rests at the start of a gray track. */
export const Off: Story = { args: { on: false } };

/** A disabled switch fades to half opacity and ignores clicks. */
export const Disabled: Story = { args: { on: true, disabled: true } };

/**
 * `md` and `sm`, on and off. This example draws `SwitchTrack`, the visual
 * part, to show all four at once.
 */
export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      <SwitchTrack on size="md" />
      <SwitchTrack on={false} size="md" />
      <SwitchTrack on size="sm" />
      <SwitchTrack on={false} size="sm" />
    </div>
  ),
};

/** A working switch: click it, or tab to it and press Space. */
export const Interactive: Story = {
  render: function InteractiveSwitch() {
    const [on, setOn] = useState(false);
    return <Switch on={on} onChange={setOn} ariaLabel="Notifications" />;
  },
};

/** Named by a visible `<label htmlFor>` instead of `ariaLabel`; clicking the text flips it. */
export const WithLabel: Story = {
  render: function WithLabelSwitch() {
    const [on, setOn] = useState(true);
    return (
      <div className="flex w-72 items-center justify-between gap-3">
        <label htmlFor="story-digest-switch" className="text-body text-[var(--text-primary)]">
          Daily digest
        </label>
        <Switch id="story-digest-switch" on={on} onChange={setOn} />
      </div>
    );
  },
};
