import "@testing-library/jest-dom/vitest";
import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

function Fruit({
  onValueChange,
  name,
  triggerRef,
}: {
  onValueChange?: (value: string) => void;
  name?: string;
  triggerRef?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <Select name={name} defaultValue="apple" onValueChange={onValueChange}>
      <SelectTrigger ref={triggerRef} aria-label="Fruit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="apple">Apple</SelectItem>
        <SelectItem value="banana" disabled>
          Banana
        </SelectItem>
        <SelectItem value="cherry">Cherry</SelectItem>
      </SelectContent>
    </Select>
  );
}

describe("Select", () => {
  it("opens from the keyboard, skips a disabled option, and picks with Enter", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Fruit onValueChange={onValueChange} />);
    await user.tab();
    await user.keyboard("{Enter}");
    const listbox = await screen.findByRole("listbox");
    expect(screen.getByRole("option", { name: "Banana" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: "Apple" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("option", { name: "Cherry" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onValueChange).toHaveBeenCalledWith("cherry");
    expect(listbox).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Fruit" })).toHaveTextContent("Cherry");
  });

  it("does not pick a disabled option on click", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Fruit onValueChange={onValueChange} />);
    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    await user.click(await screen.findByRole("option", { name: "Banana" }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("submits its value under `name` inside a form", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      return new FormData(event.currentTarget).get("fruit");
    });
    render(
      <form onSubmit={onSubmit}>
        <Fruit name="fruit" />
        <button type="submit">Save</button>
      </form>,
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveLastReturnedWith("apple");

    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    await user.click(await screen.findByRole("option", { name: "Cherry" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveLastReturnedWith("cherry");
  });

  it("forwards its ref to the trigger", () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Fruit triggerRef={ref} />);
    expect(ref.current).toBe(screen.getByRole("combobox", { name: "Fruit" }));
  });
});
