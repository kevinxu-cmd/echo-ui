/**
 * Per-node run I/O block for the workflow inspectors — shows the selected
 * node's input/output for the active engine run. The last of each inspector's
 * sections by default (agent / trigger / human / file).
 */
import { useTranslation } from "react-i18next";
import type { RunStepDetail } from "~/lib/workflows.mappers";
import { PanelSection } from "~/components/ui/organisms/detail-panel";
import { StepIO } from "~/components/workflow/step-io";

/** Per-node run I/O block for the right inspector during/after an engine run. */
export function WorkflowInspectorRunIO({
  step,
  nodeLabels,
  runSteps,
}: {
  step: RunStepDetail | null | undefined;
  nodeLabels?: Record<string, string>;
  runSteps?: readonly RunStepDetail[];
}) {
  const { t } = useTranslation("common");
  if (step == null) return null;
  return (
    <PanelSection variant="label" label={t("workflow.thisRun", "This run")}>
      <StepIO
        step={step}
        showHeader={false}
        runSteps={runSteps}
        nodeNames={nodeLabels ? new Map(Object.entries(nodeLabels)) : undefined}
      />
    </PanelSection>
  );
}
