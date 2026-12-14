/**
 * Every configured trigger card takes itself off the node the same way: one X in
 * the card header. The webhook card used to be the exception - it carried a
 * role="switch" toggle plus a second red "Delete trigger" button - so this
 * renders the real cards side by side to keep that affordance uniform.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { WorkflowTriggerDefinitionEditorBlocks } from "~/components/workflow/inspectors/trigger-inspector";
import type { TriggerAddKind, TriggerDefinition } from "~/components/workflow/canvas-model";

const DEF_ID = "d1";

function renderCard(kind: TriggerAddKind, onRemove = vi.fn()) {
  const definitions: TriggerDefinition[] = [{ id: DEF_ID, triggerAddKind: kind }];
  render(
    <WorkflowTriggerDefinitionEditorBlocks
      ownerId="t1"
      definitions={definitions}
      onPatchDefinition={vi.fn()}
      onRemoveDefinition={onRemove}
    />,
  );
  return onRemove;
}

describe("trigger definition cards", () => {
  it.each(["webhook", "schedule", "manual", "file_upload", "event"] as const)(
    "removes the %s trigger from an X in the card header",
    async (kind) => {
      const onRemove = renderCard(kind);
      const remove = screen.getByRole("button", {
        name: new RegExp(`^Remove this .* trigger from the node$`),
      });
      await userEvent.click(remove);
      expect(onRemove).toHaveBeenCalledWith(DEF_ID);
    },
  );

  it("names the webhook fields and reads the secret's hint with it", () => {
    renderCard("webhook");
    expect(screen.getByRole("textbox", { name: "Webhook URL" })).toHaveAttribute("readonly");
    expect(screen.getByRole("textbox", { name: "Webhook Secret" })).toHaveAccessibleDescription(
      /Callers must include this in the x-webhook-secret header\./,
    );
  });

  it("names the event trigger's fields", () => {
    renderCard("event");
    expect(screen.getByRole("combobox", { name: "Provider" })).toHaveTextContent("GitHub");
    expect(screen.getByRole("combobox", { name: "Event" })).toHaveTextContent("Issue opened");
    expect(screen.getByRole("textbox", { name: "Repository filter (optional)" })).toBeInTheDocument();
  });
});
