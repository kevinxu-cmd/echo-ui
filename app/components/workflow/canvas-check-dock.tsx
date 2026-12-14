// Presentational only: every side effect arrives as a callback.

import { FlaskConical, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Tooltip } from "~/components/ui/molecules/tooltip";

/**
 * The Check workflow button that floats at the bottom center of the workflow
 * editor's canvas. It checks the workflow for problems without running any of
 * its agents, and the verdict appears just above it.
 *
 * Place `WorkflowCheckMessages` directly above it for the verdict: the verdict,
 * not this button, offers Run once the workflow is ready.
 */
export function WorkflowCheckDock({
  onCheck,
  checkBusy,
}: {
  /** Called when the reader clicks the button to check the workflow. */
  onCheck: () => void;
  /** True while a check runs, which shows a spinner and disables the button. */
  checkBusy: boolean;
}) {
  const { t } = useTranslation("common");
  return (
    <div className="flex items-center gap-2">
      <div
        className="flex items-center gap-1 rounded-[16px] p-1.5 shadow-[0px_8px_15px_0px_rgba(0,0,0,0.18)]"
        style={{ backgroundColor: "var(--text-primary)" }}
      >
        {/*
          To the side, not on top: the check's verdict stacks directly above
          the dock, and a tooltip there would cover it. The offset clears the
          dock's 6px padding, then leaves the tooltip's usual 6px gap.
        */}
        <Tooltip label={t("workflow.checkWorkflow", "Check workflow")} side="right" sideOffset={12}>
          <button
            type="button"
            aria-label={t("workflow.checkWorkflow", "Check workflow")}
            disabled={checkBusy}
            onClick={onCheck}
            className="flex size-9 items-center justify-center rounded-[10px] text-[var(--text-inverse)] transition-colors hover:bg-[var(--text-inverse)]/10 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:opacity-60"
          >
            {checkBusy ? (
              <Loader2
                className="size-5 animate-spin motion-reduce:animate-none"
                strokeWidth={2}
                aria-hidden
              />
            ) : (
              <FlaskConical className="size-5" strokeWidth={2} aria-hidden />
            )}
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
