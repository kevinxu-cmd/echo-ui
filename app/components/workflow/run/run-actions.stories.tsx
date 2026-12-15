import type { Meta, StoryObj } from "@storybook/react-vite";

import { RunActions } from "./run-actions";

const meta = {
  title: "Features/Workflow/Run/RunActions",
  component: RunActions,
  args: {
    target: { runId: "run-12", status: "running", canMutate: true, detailLoaded: true },
    busy: false,
    onStop: () => {},
    onRetry: () => {},
    onStartRun: () => {},
    startDisabled: false,
    startDisabledReason: null,
    onPublish: () => {},
    onCopyLink: () => {},
    onReconnect: () => {},
    onDownload: () => {},
  },
  parameters: { docs: { story: { height: 280 } } },
} satisfies Meta<typeof RunActions>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Run mode's header actions while a run is going: Stop, plus a menu to copy its link or download it. */
export const Running: Story = {};

/** A failed run offers Retry. */
export const Failed: Story = { args: { target: { runId: "run-12", status: "failed", canMutate: true, detailLoaded: true } } };

/** No run tab open: a plain Run. */
export const NoRun: Story = { args: { target: null } };
