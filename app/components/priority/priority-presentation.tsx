/**
 * How priority states look and read, in one place.
 *
 * Colors come from the palettes the logs and workflow surfaces already use
 * (`ECHO_STATE_COLORS`, the `runStatusChip` map) rather than a new alert ramp,
 * so nobody has to learn a second palette. Urgency is carried by the bell
 * count, not by making every dot red.
 */
import { useTranslation } from "react-i18next";
import type { PriorityKind, WorkflowActivityStatus } from "~/lib/priority-types";

export type StatePresentation = { token: string; labelKey: string };

export const KIND_PRESENTATION: Record<PriorityKind, StatePresentation> = {
  waiting: { token: "var(--accent-yellow)", labelKey: "priority.waitingOnApproval" },
  failed: { token: "var(--accent-red)", labelKey: "priority.failed" },
  severeDrift: { token: "var(--accent-purple)", labelKey: "echo.severeDrift" },
  assistantRefusal: { token: "var(--accent-blue)", labelKey: "echo.assistantRefusal" },
  imageReview: { token: "var(--accent-orange)", labelKey: "priority.imageReview" },
};

export const WORKFLOW_STATUS_PRESENTATION: Record<WorkflowActivityStatus, StatePresentation> = {
  running: { token: "var(--accent-blue)", labelKey: "priority.running" },
  waiting: { token: KIND_PRESENTATION.waiting.token, labelKey: "priority.needsApproval" },
  failed: { token: KIND_PRESENTATION.failed.token, labelKey: "priority.failed" },
  idle: { token: "var(--text-muted)", labelKey: "priority.idle" },
};

/**
 * A small colored dot that marks a workflow or chat state, such as failed or
 * waiting on approval, in the Priority list and the Notifications section of
 * Settings. `WorkflowStatusIndicator` pairs it with a label, so a state has one
 * color everywhere.
 *
 * The dot is decorative, so always name the state in text beside it. Pass its
 * color as `token`, usually from `KIND_PRESENTATION` or
 * `WORKFLOW_STATUS_PRESENTATION`.
 */
export function StatusDot({
  token,
}: {
  /** The dot's color: any CSS color, usually a theme variable such as `var(--accent-red)`. */
  token: string;
}) {
  return (
    <span className="size-[6px] shrink-0 rounded-full" style={{ background: token }} aria-hidden />
  );
}

/**
 * A workflow's state as a colored dot and a label: Running, Needs approval,
 * Failed, or Idle. It appears in the workflow library's list and on workflow
 * cards, in the colors of the Priority list.
 */
export function WorkflowStatusIndicator({
  status,
}: {
  /** The workflow's state. `waiting` means a run is waiting on approval, and reads as Needs approval. */
  status: WorkflowActivityStatus;
}) {
  const { t } = useTranslation();
  const { token, labelKey } = WORKFLOW_STATUS_PRESENTATION[status];
  return (
    <span className="flex min-w-0 items-center gap-[6px]">
      <StatusDot token={token} />
      <span className="truncate text-small text-[var(--text-secondary)]">{t(labelKey)}</span>
    </span>
  );
}
