import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { WorkflowGraphView } from "~/components/workflow/canvas";

function renderDock({ stopDisabled }: { stopDisabled: boolean }) {
  const onRun = vi.fn();
  render(
    <WorkflowGraphView
      triggers={[{ id: "t1", x: 0, y: 0, definitions: [] }]}
      agents={[]}
      humans={[]}
      edges={[]}
      onRun={onRun}
      runDisabled={false}
      running={false}
      onStop={() => {}}
      stopDisabled={stopDisabled}
      stopping={false}
    />,
  );
  const dock = screen.getByRole("toolbar", { name: "Workflow tools" });
  return { dock, onRun };
}

describe("Run mode dock", () => {
  it("describes Run in a tooltip without renaming it, and still runs on click", async () => {
    const user = userEvent.setup();
    const { onRun } = renderDock({ stopDisabled: false });
    const run = screen.getByRole("button", { name: "Run" });

    await user.hover(run);

    expect(await screen.findByRole("tooltip")).toHaveTextContent("Trigger a run of this workflow.");
    expect(run).toHaveAccessibleName("Run");
    expect(run).toHaveAccessibleDescription("Trigger a run of this workflow.");
    await user.click(run);
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it("explains a disabled Stop to keyboard users too", () => {
    renderDock({ stopDisabled: true });
    const stop = screen.getByRole("button", { name: "Stop" });
    expect(stop).toBeDisabled();

    // A disabled button cannot take focus, so its tooltip wrapper does.
    const wrapper = stop.parentElement as HTMLElement;
    expect(wrapper).toHaveAttribute("tabindex", "0");
    act(() => wrapper.focus());

    expect(screen.getByRole("tooltip")).toHaveTextContent("Cancel the active run. Not available yet.");
  });
});
