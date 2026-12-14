import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { RunsLauncher, type RunnableWorkflow } from "./runs-launcher";

const WORKFLOWS: RunnableWorkflow[] = [
  { id: "w1", name: "Price & Stock Watch", triggerKinds: ["cron"] },
  { id: "w2", name: "Support escalation", triggerKinds: ["webhook"] },
];

function setup(overrides: Partial<Parameters<typeof RunsLauncher>[0]> = {}) {
  const onSelect = vi.fn();
  const onRun = vi.fn();
  render(
    <RunsLauncher
      workflows={WORKFLOWS}
      selected={null}
      onSelect={onSelect}
      busy={false}
      onRun={onRun}
      {...overrides}
    />,
  );
  return { onSelect, onRun };
}

describe("RunsLauncher", () => {

  it("reports the pick upward instead of keeping it", async () => {
    const user = userEvent.setup();
    const { onSelect } = setup();

    await user.click(screen.getByRole("button", { name: /Choose a workflow/ }));
    await user.click(await screen.findByRole("menuitem", { name: /Support escalation/ }));

    expect(onSelect).toHaveBeenCalledWith("w2");
  });

  it("will not run until a workflow is chosen", () => {
    setup();

    expect(screen.getByRole("button", { name: /Run now/ })).toBeDisabled();
  });

  it("runs the picked workflow", async () => {
    const user = userEvent.setup();
    const { onRun } = setup({ selected: WORKFLOWS[1] });

    await user.click(screen.getByRole("button", { name: /Run now/ }));

    expect(onRun).toHaveBeenCalledWith(WORKFLOWS[1]);
  });

  it("explains itself when there is nothing the viewer may start", () => {
    setup({ workflows: [] });

    expect(screen.getByRole("button", { name: /No workflows you can run/ })).toBeDisabled();
  });
});
