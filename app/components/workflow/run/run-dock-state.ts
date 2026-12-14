/**
 * Enable/disable matrix for the Run page's bottom dock.
 *
 * Kept pure so the matrix is testable without mounting RunScreen, which drags
 * in the graph view's viewport measurement. The dock's JSX is a pass-through,
 * and the dock itself already lives inside `WorkflowGraphView` - this only
 * decides what to hand it.
 */

import { isTerminalRunStatus } from "~/lib/workflow-view";
import type { WorkflowRunStatus } from "~/lib/workflows.mappers";

export type RunDockState = {
  runDisabled: boolean;
  running: boolean;
  stopDisabled: boolean;
};

export function runDockState(input: {
  status: WorkflowRunStatus | null;
  /** The backend limits run mutations to the run's creator (`_require_run_owner`),
   *  so a viewer who did not start it gets a disabled Stop rather than a 403. */
  canMutate: boolean;
  /** Another run mutation is already in flight. */
  busy: boolean;
  /** The host's reason a new run cannot start (unsaved graph, missing trigger). */
  startDisabled: boolean;
}): RunDockState {
  // A run suspended at a checkpoint ("waiting") has not finished, so Stop stays
  // live for it - only the terminal statuses retire the control.
  const running = input.status != null && !isTerminalRunStatus(input.status);
  return {
    running,
    runDisabled: input.startDisabled,
    stopDisabled: !running || !input.canMutate || input.busy,
  };
}
