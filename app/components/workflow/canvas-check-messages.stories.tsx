import { Fragment, useEffect, useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowCheckDock } from "./canvas-check-dock";
import { WorkflowCheckMessages } from "./canvas-check-messages";

// The canvas's dotted surface, so the verdict reads as floating over it.
const CANVAS_STYLE = {
  backgroundColor: "var(--bg-primary)",
  backgroundImage:
    "radial-gradient(circle, color-mix(in srgb, var(--text-disabled) 28%, transparent) 1px, transparent 1px)",
  backgroundSize: "16px 16px",
} as const;

// How long the stand-in check "runs" before the verdict shows again.
const RECHECK_MS = 600;

// Under the verdict's 8-second clock, so a new nonce always lands first.
const HOLD_MS = 5_000;

/**
 * The bottom of the canvas, with the check dock under the verdict as the
 * editor places them. Clicking the dock checks again: the verdict hides while
 * "checking", then remounts. With `hold`, a fresh nonce keeps restarting the
 * verdict's clock, so it never clears itself.
 */
function CanvasBottom({ hold, children }: { hold: boolean; children: (nonce: number) => ReactNode }) {
  const [nonce, setNonce] = useState(1);
  const [checks, setChecks] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!hold) return;
    const timer = window.setInterval(() => setNonce((n) => n + 1), HOLD_MS);
    return () => window.clearInterval(timer);
  }, [hold]);
  useEffect(() => {
    if (!busy) return;
    const timer = window.setTimeout(() => {
      setBusy(false);
      setChecks((n) => n + 1);
    }, RECHECK_MS);
    return () => window.clearTimeout(timer);
  }, [busy]);
  return (
    <div
      className="flex h-[304px] flex-col items-center justify-end gap-2 overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] px-3 pb-3"
      style={CANVAS_STYLE}
    >
      {busy ? null : <Fragment key={checks}>{children(nonce)}</Fragment>}
      <WorkflowCheckDock onCheck={() => setBusy(true)} checkBusy={busy} />
    </div>
  );
}

const meta = {
  title: "Features/Workflow/CheckMessages",
  component: WorkflowCheckMessages,
  args: {
    state: "issues",
    nonce: 1,
    messages: [],
    onFocusNode: () => {},
    onRun: () => {},
  },
  argTypes: {
    state: { control: "inline-radio", options: ["idle", "checking", "ready", "issues"] },
    messages: { control: false },
    onFocusNode: { control: false },
    onRun: { control: false },
  },
  decorators: [
    // In the docs (the `embed` global) the verdict holds still, so a reader
    // who scrolls to it later, or an Overview card, still finds it. The
    // Storybook canvas lets it clear after 8 seconds, as the editor does.
    (Story, context) => (
      <CanvasBottom hold={context.globals.embed === true}>
        {(nonce) => <Story args={{ ...context.args, nonce }} />}
      </CanvasBottom>
    ),
  ],
} satisfies Meta<typeof WorkflowCheckMessages>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * A check that found problems. Red findings stop the workflow from running,
 * and amber ones are advice; click a finding tied to a step to move the
 * canvas to that step. In the editor, the verdict clears itself after 8
 * seconds unless you hover it; here it stays so you can read it.
 */
export const Findings: Story = {
  args: {
    state: "issues",
    messages: [
      {
        kind: "note",
        key: "trigger-type",
        text: "This trigger has no type. Add a schedule, webhook, manual, or file upload.",
        node: { kind: "trigger", id: "trigger-1" },
        blocking: true,
      },
      {
        kind: "note",
        key: "agent-missing",
        text: "Summarize contract has no agent selected. Pick one in its panel.",
        node: { kind: "agent", id: "agent-1" },
        blocking: true,
      },
      {
        kind: "note",
        key: "unsaved",
        text: "You have unsaved changes. This check covers the graph as it is on screen.",
        node: null,
        blocking: false,
      },
    ],
  },
};

/**
 * Nothing stops the workflow from running, so the verdict offers Run. Hover
 * the question mark to see what the check covers: it does not run any agents,
 * so a run can still fail.
 */
export const Ready: Story = {
  name: "Ready to run",
  args: {
    state: "ready",
    messages: [{ kind: "ready", key: "ready" }],
  },
};

/** A workflow that is ready to run can still come with advice, shown in amber below Run. */
export const ReadyWithWarning: Story = {
  name: "Ready to run, with advice",
  args: {
    state: "ready",
    messages: [
      { kind: "ready", key: "ready" },
      {
        kind: "note",
        key: "merge-unused",
        text: "Draft reply has only one incoming step, so its merge setting has no effect.",
        node: null,
        blocking: false,
      },
    ],
  },
};

/**
 * The verdict shows at most five findings, so it never covers the workflow it
 * points at. The last one says how many more there are.
 */
export const ManyFindings: Story = {
  name: "More findings than fit",
  args: {
    state: "issues",
    messages: [
      {
        kind: "note",
        key: "trigger-type",
        text: "This trigger has no type. Add a schedule, webhook, manual, or file upload.",
        node: { kind: "trigger", id: "trigger-1" },
        blocking: true,
      },
      {
        kind: "note",
        key: "agent-missing",
        text: "Summarize contract has no agent selected. Pick one in its panel.",
        node: { kind: "agent", id: "agent-1" },
        blocking: true,
      },
      {
        kind: "note",
        key: "agent-input",
        text: "Classify risk needs an Input, or it receives an empty message.",
        node: { kind: "agent", id: "agent-2" },
        blocking: true,
      },
      {
        kind: "note",
        key: "checkpoint-unreachable",
        text: "This checkpoint is not connected to the trigger, so it will never run.",
        node: { kind: "human", id: "human-1" },
        blocking: true,
      },
      {
        kind: "note",
        key: "overflow",
        text: "And 3 more findings. Fix the ones above and check again.",
        node: null,
        blocking: true,
      },
    ],
  },
};
