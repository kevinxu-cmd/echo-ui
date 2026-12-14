import { useTranslation } from "react-i18next";

import { runStatusChip, type RunStatusChip } from "~/lib/workflow-view";
import type { WorkflowRunStatus } from "~/lib/workflows.mappers";

export function useRunStatusChip(): (status: WorkflowRunStatus) => RunStatusChip {
  const { t } = useTranslation("common");
  return (status) => {
    const chip = runStatusChip(status);
    return { ...chip, label: t(`runStatus.${status}`, chip.label) };
  };
}
