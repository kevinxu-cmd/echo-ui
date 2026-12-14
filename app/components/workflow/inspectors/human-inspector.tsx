/**
 * Checkpoint (human-approval) inspector for the workflow editor panel host. The
 * host owns the panel chrome (width, border, back header); this is the body.
 */
import { useTranslation } from "react-i18next";
import { UserCheck } from "lucide-react";
import type { RunStepDetail } from "~/lib/workflows.mappers";
import { PanelSection, PanelSections } from "~/components/ui/organisms/detail-panel";
import { WorkflowInspectorRunIO } from "~/components/workflow/inspectors/run-io";
import {
  WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS,
  WORKFLOW_SIDEBAR_HEADING_TITLE_CLASS,
} from "~/components/workflow/canvas";
import { OverlayScrollArea } from "~/components/ui/atoms/overlay-scroll-area";

const HUMAN_INSPECTOR_SECTIONS = ["node", "run"] as const;

/** Inspector for a human-approval node. */
export function WorkflowHumanInspectorPanel({
  runStep = null,
  runSteps,
  nodeLabels,
}: {
  runStep?: RunStepDetail | null;
  /** The whole run, so an email approval can name its attachments. */
  runSteps?: readonly RunStepDetail[];
  nodeLabels?: Record<string, string>;
}) {
  const { t } = useTranslation("common");
  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden" aria-label={t("workflow.checkpoint", "Checkpoint")}>
      <OverlayScrollArea viewportClassName="flex flex-col">
        <PanelSections
          panel="node-human"
          order={HUMAN_INSPECTOR_SECTIONS}
          sections={{
            node: (
              <PanelSection variant="label" label={t("workflow.node", "Node")}>
                <div className="flex w-full items-start gap-2 px-1 py-1">
                  <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] p-px">
                    <UserCheck className="size-[19px] shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
                  </div>
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-0.5">
                    <p className={`${WORKFLOW_SIDEBAR_HEADING_TITLE_CLASS} text-[var(--text-secondary)]`}>{t("workflow.checkpoint", "Checkpoint")}</p>
                    <p className={`${WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS} text-[var(--text-muted)]`}>
                      {t("workflow.checkpointDesc", "Pauses the run for a decision")}
                    </p>
                  </div>
                </div>
                <p className={`${WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS} text-[var(--text-muted)]`}>
                  {t("workflow.checkpointDetail", "When a run reaches this step, it waits until someone approves or rejects. The decision is passed to the next steps, so a condition can use it to decide what happens next.")}
                </p>
              </PanelSection>
            ),
            run: runStep != null ? <WorkflowInspectorRunIO step={runStep} runSteps={runSteps} nodeLabels={nodeLabels} /> : null,
          }}
        />
      </OverlayScrollArea>
    </div>
  );
}
