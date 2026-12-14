import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { SegmentedControl, SEGMENTED_CONTROL_SIZES, type SegmentedControlOption } from "./segmented-control";

const meta = {
  title: "Molecules/SegmentedControl",
  component: SegmentedControl,
  argTypes: {
    size: { control: "inline-radio", options: SEGMENTED_CONTROL_SIZES },
    options: { control: false },
    value: { control: false },
    onValueChange: { control: false },
  },
} satisfies Meta<typeof SegmentedControl>;
export default meta;

type Story = StoryObj<typeof meta>;

const MODES: SegmentedControlOption<string>[] = [
  { value: "canvas", label: "Canvas" },
  { value: "eval", label: "Eval" },
  { value: "run", label: "Run" },
];

const ARGS = { options: MODES, value: "canvas", onValueChange: () => {}, "aria-label": "Editor mode" };

/** Three editor modes at the default `md` size. Click an option, or use the arrow keys. */
export const Default: Story = {
  args: ARGS,
  render: function DefaultStory() {
    const [mode, setMode] = useState("canvas");
    return (
      <SegmentedControl
        options={[
          { value: "canvas", label: "Canvas" },
          { value: "eval", label: "Eval" },
          { value: "run", label: "Run" },
        ]}
        value={mode}
        onValueChange={setMode}
        aria-label="Editor mode"
      />
    );
  },
};

/** `sm`, for 32px toolbars. */
export const Small: Story = {
  args: ARGS,
  render: function SmallStory() {
    const [mode, setMode] = useState("canvas");
    return <SegmentedControl options={MODES} value={mode} onValueChange={setMode} size="sm" aria-label="Editor mode" />;
  },
};

/** `xs`, for dense toolbars such as the run console's Console and Timeline switch. */
export const ExtraSmall: Story = {
  args: ARGS,
  render: function ExtraSmallStory() {
    const [mode, setMode] = useState("canvas");
    return <SegmentedControl options={MODES} value={mode} onValueChange={setMode} size="xs" aria-label="Editor mode" />;
  },
};

/** A disabled option stays visible, and its `title` says why it is unavailable. The arrow keys skip it. */
export const DisabledOption: Story = {
  args: ARGS,
  render: function DisabledOptionStory() {
    const [mode, setMode] = useState("canvas");
    return (
      <SegmentedControl
        options={[
          { value: "canvas", label: "Canvas" },
          { value: "eval", label: "Eval" },
          { value: "run", label: "Run", disabled: true, title: "Save the draft to run it" },
        ]}
        value={mode}
        onValueChange={setMode}
        aria-label="Editor mode"
      />
    );
  },
};
