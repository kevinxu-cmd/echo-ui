// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { createRef } from "react";
import * as Popover from "@radix-ui/react-popover";
import * as Tooltip from "@radix-ui/react-tooltip";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "./checkbox";

describe("Checkbox", () => {
  it("fires onChange without the click bubbling to the row", () => {
    const onChange = vi.fn();
    const rowClick = vi.fn();
    render(
      <div onClick={rowClick}>
        <Checkbox checked={false} onChange={onChange} ariaLabel="Select row" />
      </div>,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Select row" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(rowClick).not.toHaveBeenCalled();
  });

  it("toggles on Space, not on Enter, and lets Enter reach its parent", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const parentKeys: string[] = [];
    render(
      <div onKeyDown={(event) => parentKeys.push(event.key)}>
        <Checkbox checked={false} onChange={onChange} ariaLabel="Select row" />
      </div>,
    );
    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Select row" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onChange).not.toHaveBeenCalled();
    expect(parentKeys).toEqual(["Enter"]);
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("reports the mixed state", () => {
    render(<Checkbox checked={false} indeterminate onChange={() => {}} ariaLabel="Select all" />);
    expect(screen.getByRole("checkbox", { name: "Select all" })).toHaveAttribute("aria-checked", "mixed");
  });

  it("is named by a label, toggles from it, and passes aria through", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <>
        <label htmlFor="notify">Email me</label>
        <Checkbox id="notify" checked={false} onChange={onChange} aria-describedby="notify-hint" />
        <p id="notify-hint">At most once a day</p>
      </>,
    );
    const box = screen.getByRole("checkbox", { name: "Email me" });
    expect(box).toHaveAccessibleDescription("At most once a day");
    await user.click(screen.getByText("Email me"));
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("is named by aria-labelledby", () => {
    render(
      <>
        <span id="col">Select every visible row</span>
        <Checkbox checked onChange={() => {}} aria-labelledby="col" />
      </>,
    );
    expect(screen.getByRole("checkbox", { name: "Select every visible row" })).toBeChecked();
  });

  it("lets a caller's onClick run first and cancel the toggle", () => {
    const onChange = vi.fn();
    const onClick = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(<Checkbox checked={false} onChange={onChange} onClick={onClick} ariaLabel="Select row" />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select row" }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not toggle when disabled", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Checkbox checked={false} onChange={onChange} ariaLabel="Select row" disabled />);
    await user.click(screen.getByRole("checkbox", { name: "Select row" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("forwards its ref to the button", () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Checkbox ref={ref} checked={false} onChange={() => {}} ariaLabel="Select row" />);
    expect(ref.current).toBe(screen.getByRole("checkbox", { name: "Select row" }));
  });

  it("can be a Popover trigger: one click toggles it and opens the popover", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Popover.Root>
        <Popover.Trigger asChild>
          <Checkbox checked={false} onChange={onChange} ariaLabel="Select row" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content>Row details</Popover.Content>
        </Popover.Portal>
      </Popover.Root>,
    );
    const box = screen.getByRole("checkbox", { name: "Select row" });
    await user.click(box);
    expect(onChange).toHaveBeenCalledOnce();
    expect(await screen.findByText("Row details")).toBeInTheDocument();
    expect(box).toHaveAttribute("aria-expanded", "true");
  });

  it("can be a Tooltip trigger: focus shows the tip as its description", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip.Provider delayDuration={0}>
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <Checkbox checked={false} onChange={() => {}} ariaLabel="Select row" />
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content>Only admins can select</Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>,
    );
    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Only admins can select");
    expect(screen.getByRole("checkbox", { name: "Select row" })).toHaveAccessibleDescription("Only admins can select");
  });
});
