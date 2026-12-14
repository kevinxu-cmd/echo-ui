import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SegmentedControl } from "./segmented-control";

const MODES = [
  { value: "canvas", label: "Canvas" },
  { value: "eval", label: "Eval" },
  { value: "run", label: "Run" },
];

function renderControl(
  value: string,
  options: { value: string; label: string; disabled?: boolean; title?: string }[] = MODES,
) {
  const onValueChange = vi.fn();
  render(<SegmentedControl options={options} value={value} onValueChange={onValueChange} aria-label="Editor mode" />);
  return onValueChange;
}

describe("SegmentedControl", () => {
  it("reports the clicked segment", () => {
    const onValueChange = renderControl("canvas");
    fireEvent.click(screen.getByRole("radio", { name: "Run" }));
    expect(onValueChange).toHaveBeenCalledWith("run");
  });

  it("does not report a disabled segment, and explains why", async () => {
    const user = userEvent.setup();
    const onValueChange = renderControl("canvas", [
      { value: "canvas", label: "Canvas" },
      { value: "run", label: "Run", disabled: true, title: "Save the draft to run it" },
    ]);
    const run = screen.getByRole("radio", { name: "Run" });
    expect(run).toBeDisabled();
    await user.hover(run);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Save the draft to run it");
    fireEvent.click(run);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("keeps one tab stop when disabled segments explain themselves, and still says why to assistive tech", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Back</button>
        <SegmentedControl
          aria-label="Editor mode"
          value="canvas"
          onValueChange={() => {}}
          options={[
            { value: "canvas", label: "Canvas" },
            { value: "eval", label: "Eval", disabled: true, title: "Save the draft to evaluate it" },
            { value: "run", label: "Run", disabled: true, title: "Save the draft to run it" },
          ]}
        />
        <button type="button">Publish</button>
      </>,
    );
    screen.getByRole("button", { name: "Back" }).focus();
    await user.tab();
    expect(screen.getByRole("radio", { name: "Canvas" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Publish" })).toHaveFocus();

    expect(screen.getByRole("radio", { name: "Eval" })).toHaveAccessibleDescription("Save the draft to evaluate it");
    expect(screen.getByRole("radio", { name: "Run" })).toHaveAccessibleDescription("Save the draft to run it");
  });

  it("puts only the active segment in the tab order, falling back to the first enabled one", () => {
    renderControl("canvas", [
      { value: "canvas", label: "Canvas", disabled: true },
      { value: "eval", label: "Eval" },
      { value: "run", label: "Run" },
    ]);
    expect(screen.getByRole("radio", { name: "Canvas" })).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("radio", { name: "Eval" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: "Run" })).toHaveAttribute("tabindex", "-1");
  });

  const SKIP_MIDDLE = [
    { value: "canvas", label: "Canvas" },
    { value: "eval", label: "Eval", disabled: true },
    { value: "run", label: "Run" },
  ];
  const SKIP_FIRST = [
    { value: "canvas", label: "Canvas", disabled: true },
    { value: "eval", label: "Eval" },
    { value: "run", label: "Run" },
  ];
  const EDGES_DISABLED = [
    { value: "a", label: "A", disabled: true },
    { value: "b", label: "B" },
    { value: "c", label: "C" },
    { value: "d", label: "D", disabled: true },
  ];

  it.each([
    ["ArrowRight", MODES, "canvas", "eval"],
    ["ArrowDown", MODES, "canvas", "eval"],
    ["ArrowLeft", MODES, "run", "eval"],
    ["ArrowUp", MODES, "run", "eval"],
    ["ArrowRight", MODES, "run", "canvas"],
    ["ArrowLeft", MODES, "canvas", "run"],
    ["ArrowRight", SKIP_MIDDLE, "canvas", "run"],
    ["ArrowLeft", SKIP_MIDDLE, "run", "canvas"],
    ["ArrowRight", SKIP_FIRST, "run", "eval"],
    ["Home", EDGES_DISABLED, "c", "b"],
    ["End", EDGES_DISABLED, "b", "c"],
  ])("%s from %#: moves focus and selection", (key, options, from, to) => {
    const onValueChange = renderControl(from, options);
    const fromLabel = options.find((o) => o.value === from)!.label;
    const toLabel = options.find((o) => o.value === to)!.label;
    fireEvent.keyDown(screen.getByRole("radio", { name: fromLabel }), { key });
    expect(onValueChange).toHaveBeenCalledWith(to);
    expect(screen.getByRole("radio", { name: toLabel })).toHaveFocus();
  });
});

describe("SegmentedControl props", () => {
  it("passes props and ref to the group, and a caller's preventDefault() opts a key out", () => {
    const ref = createRef<HTMLDivElement>();
    const onValueChange = vi.fn();
    render(
      <SegmentedControl
        ref={ref}
        options={MODES}
        value="canvas"
        onValueChange={onValueChange}
        aria-label="Editor mode"
        aria-describedby="mode-hint"
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") event.preventDefault();
        }}
      />,
    );
    const group = screen.getByRole("radiogroup", { name: "Editor mode" });
    expect(ref.current).toBe(group);
    expect(group).toHaveAttribute("aria-describedby", "mode-hint");
    fireEvent.keyDown(screen.getByRole("radio", { name: "Canvas" }), { key: "ArrowDown" });
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("radio", { name: "Canvas" }), { key: "ArrowRight" });
    expect(onValueChange).toHaveBeenCalledWith("eval");
  });
});
