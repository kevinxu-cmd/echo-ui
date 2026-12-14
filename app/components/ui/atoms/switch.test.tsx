import "@testing-library/jest-dom/vitest";
import { createRef } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Switch } from "./switch";

describe("Switch", () => {
  it.each([
    { disabled: false, calls: [[true]] },
    { disabled: true, calls: [] },
  ])("toggles on click unless disabled ($disabled)", async ({ disabled, calls }) => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Switch on={false} onChange={onChange} ariaLabel="Notifications" disabled={disabled} />);
    await user.click(screen.getByRole("switch", { name: "Notifications" }));
    expect(onChange.mock.calls).toEqual(calls);
  });

  it("toggles on Space and Enter", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Switch on onChange={onChange} ariaLabel="Notifications" />);
    await user.tab();
    await user.keyboard(" ");
    await user.keyboard("{Enter}");
    expect(onChange.mock.calls).toEqual([[false], [false]]);
  });

  it("is named by a label, toggles from it, and passes aria through", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <>
        <label htmlFor="digest">Daily digest</label>
        <Switch id="digest" on={false} onChange={onChange} aria-describedby="digest-hint" />
        <p id="digest-hint">Sent at 9am</p>
      </>,
    );
    const toggle = screen.getByRole("switch", { name: "Daily digest" });
    expect(toggle).toHaveAccessibleDescription("Sent at 9am");
    await user.click(screen.getByText("Daily digest"));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("is named by aria-labelledby", () => {
    render(
      <>
        <span id="row-title">Owned by me</span>
        <Switch on onChange={() => {}} aria-labelledby="row-title" />
      </>,
    );
    expect(screen.getByRole("switch", { name: "Owned by me" })).toBeChecked();
  });

  it("lets a caller's onClick cancel the toggle", () => {
    const onChange = vi.fn();
    render(
      <Switch on={false} onChange={onChange} onClick={(event) => event.preventDefault()} ariaLabel="Notifications" />,
    );
    fireEvent.click(screen.getByRole("switch", { name: "Notifications" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("forwards its ref and works as a Tooltip trigger", async () => {
    const user = userEvent.setup();
    const ref = createRef<HTMLButtonElement>();
    render(
      <Tooltip.Provider delayDuration={0}>
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <Switch ref={ref} on={false} onChange={() => {}} ariaLabel="Notifications" />
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content>Muted until Monday</Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>,
    );
    const toggle = screen.getByRole("switch", { name: "Notifications" });
    expect(ref.current).toBe(toggle);
    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Muted until Monday");
  });
});
