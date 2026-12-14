import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { EditorModeSwitch } from "./editor-mode-switch";

describe("EditorModeSwitch", () => {
  it("fires onModeChange with the clicked mode", () => {
    const onModeChange = vi.fn();
    render(<EditorModeSwitch mode="canvas" onModeChange={onModeChange} hasDraft />);
    fireEvent.click(screen.getByRole("radio", { name: "Run" }));
    expect(onModeChange).toHaveBeenCalledWith("run");
  });

  it("locks everything past Canvas until the draft is saved", () => {
    const onModeChange = vi.fn();
    render(<EditorModeSwitch mode="canvas" onModeChange={onModeChange} hasDraft={false} />);
    expect(screen.getByRole("radio", { name: "Canvas" })).toBeEnabled();
    const run = screen.getByRole("radio", { name: "Run" });
    expect(run).toBeDisabled();
    fireEvent.click(run);
    expect(onModeChange).not.toHaveBeenCalled();
  });
});
