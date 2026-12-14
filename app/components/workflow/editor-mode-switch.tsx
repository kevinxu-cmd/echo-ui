import { useTranslation } from "react-i18next";
import { SegmentedControl } from "~/components/ui/molecules/segmented-control";

import { WORKFLOW_EDITOR_VISIBLE_MODES } from "./editor-mode";
import type { WorkflowEditorMode } from "./editor-mode";

const MODE_KEYS: Record<WorkflowEditorMode, string> = {
  canvas: "workflow.mode.canvas",
  eval: "workflow.mode.eval",
  run: "workflow.mode.run",
};

const MODE_FALLBACKS: Record<WorkflowEditorMode, string> = {
  canvas: "Canvas",
  eval: "Eval",
  run: "Run",
};

/**
 * The Canvas and Run switch at the top center of the workflow editor. Canvas
 * is where the workflow is built, and Run is where its runs start and play out.
 *
 * Until the workflow has a saved draft, only Canvas can be chosen, and Run's
 * tooltip says to save the draft first. Keep the mode in the URL, as the editor
 * does, so a link opens the editor in that mode.
 */
export function EditorModeSwitch({
  mode,
  onModeChange,
  hasDraft,
}: {
  /** The mode shown now. */
  mode: WorkflowEditorMode;
  /** Called with the mode the reader clicks. */
  onModeChange: (mode: WorkflowEditorMode) => void;
  /** False until the workflow has a saved draft, which disables Run. */
  hasDraft: boolean;
}) {
  const { t } = useTranslation("common");
  const lockTitle = hasDraft ? undefined : t("workflow.mode.saveDraftFirst", "Save the draft first");
  return (
    <SegmentedControl<WorkflowEditorMode>
      size="sm"
      aria-label={t("workflow.mode.ariaLabel", "Editor mode")}
      value={mode}
      onValueChange={onModeChange}
      options={WORKFLOW_EDITOR_VISIBLE_MODES.map((value) => ({
        value,
        label: t(MODE_KEYS[value], MODE_FALLBACKS[value]),
        disabled: value !== "canvas" && !hasDraft,
        title: value === "canvas" ? undefined : lockTitle,
      }))}
    />
  );
}
