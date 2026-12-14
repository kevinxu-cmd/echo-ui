import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Checkbox } from "./checkbox";
import { Switch } from "./switch";

const meta = {
  title: "Atoms/Checkbox",
  component: Checkbox,
  args: {
    ariaLabel: "Select item",
    checked: false,
    onChange: () => {},
    disabled: false,
  },
} satisfies Meta<typeof Checkbox>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A selected row: the box fills with the accent blue. */
export const Checked: Story = {
  args: {
    checked: true,
  },
};

/** An unselected row. */
export const Unchecked: Story = {
  args: {
    checked: false,
  },
};

/** `indeterminate`, for a select-all control when only some rows are selected. */
export const Indeterminate: Story = {
  args: {
    checked: false,
    indeterminate: true,
  },
};

/** A disabled checkbox fades and ignores clicks. */
export const Disabled: Story = {
  args: {
    checked: false,
    disabled: true,
  },
};

function PlaygroundContent() {
  const [checked, setChecked] = useState(false);
  const [indeterminate, setIndeterminate] = useState(false);
  const [disabled, setDisabled] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <Checkbox
          checked={checked}
          indeterminate={indeterminate}
          onChange={() => {
            setIndeterminate(false);
            setChecked(!checked);
          }}
          ariaLabel="Interactive checkbox"
          disabled={disabled}
        />
        {/* The controls are the house Switch, so the story never shows a native widget. */}
        <div className="flex flex-col gap-2 text-body text-[var(--text-primary)]">
          <div className="flex items-center gap-2">
            <Switch id="playground-checked" size="sm" on={checked} onChange={setChecked} disabled={indeterminate} />
            <label htmlFor="playground-checked">Checked</label>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="playground-indeterminate" size="sm" on={indeterminate} onChange={setIndeterminate} />
            <label htmlFor="playground-indeterminate">Indeterminate</label>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="playground-disabled" size="sm" on={disabled} onChange={setDisabled} />
            <label htmlFor="playground-disabled">Disabled</label>
          </div>
        </div>
      </div>
    </div>
  );
}

// A Storybook workbench for switching states by hand; the stories above show
// each state in the docs.
export const Playground: Story = {
  tags: ["!docs"],
  render: () => <PlaygroundContent />,
};

/** Named by a visible `<label htmlFor>`: clicking the text toggles it, and aria-describedby adds the hint. */
export const WithLabel: Story = {
  render: function WithLabel() {
    const [checked, setChecked] = useState(true);
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Checkbox
            id="story-digest"
            checked={checked}
            onChange={() => setChecked(!checked)}
            aria-describedby="story-digest-hint"
          />
          <label htmlFor="story-digest" className="text-body text-[var(--text-primary)]">
            Email me a weekly digest
          </label>
        </div>
        <p id="story-digest-hint" className="pl-6 text-small text-[var(--text-muted)]">
          Sent on Monday mornings.
        </p>
      </div>
    );
  },
};
