import "@testing-library/jest-dom/vitest";
import { createRef, useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ViewToggle, type ViewToggleValue } from "./view-toggle";

function Controlled({ onValueChange }: { onValueChange?: (value: ViewToggleValue) => void }) {
  const [value, setValue] = useState<ViewToggleValue>("grid");
  return (
    <ViewToggle
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onValueChange?.(next);
      }}
    />
  );
}

describe("ViewToggle", () => {
  it("is one tab stop: the selected option", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Controlled />
        <button type="button">After</button>
      </>,
    );
    expect(screen.getByRole("radiogroup", { name: "Layout" })).toBeInTheDocument();
    await user.tab();
    expect(screen.getByRole("radio", { name: "Grid view" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  });

  it("moves focus and selection with the arrow keys, wrapping, and Home/End", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Controlled onValueChange={onValueChange} />);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "List view" })).toHaveFocus();
    expect(screen.getByRole("radio", { name: "List view" })).toBeChecked();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Grid view" })).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("radio", { name: "List view" })).toBeChecked();
    await user.keyboard("{Home}");
    expect(screen.getByRole("radio", { name: "Grid view" })).toBeChecked();
    expect(onValueChange.mock.calls).toEqual([["list"], ["grid"], ["list"], ["grid"]]);
  });

  it("passes props and ref to the group", () => {
    const ref = createRef<HTMLDivElement>();
    render(<ViewToggle ref={ref} value="list" onValueChange={() => {}} aria-label="Agent layout" />);
    expect(ref.current).toBe(screen.getByRole("radiogroup", { name: "Agent layout" }));
    expect(screen.getByRole("radio", { name: "List view" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: "Grid view" })).toHaveAttribute("tabindex", "-1");
  });
});
