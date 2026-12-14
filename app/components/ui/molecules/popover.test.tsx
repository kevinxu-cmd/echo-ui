// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "./popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

function Fixture() {
  return (
    <Popover>
      <PopoverTrigger aria-label="Filter">Filter</PopoverTrigger>
      <PopoverContent aria-label="Filters">
        <label htmlFor="from">From</label>
        <input id="from" type="date" />
        <Select>
          <SelectTrigger aria-label="Status">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="failed">Failed</SelectItem>
          </SelectContent>
        </Select>
        <PopoverClose>Done</PopoverClose>
      </PopoverContent>
    </Popover>
  );
}

describe("Popover", () => {
  it("closes on Escape", async () => {
    const user = userEvent.setup();
    render(<Fixture />);

    await user.click(screen.getByRole("button", { name: "Filter" }));
    expect(await screen.findByLabelText("Filters")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Filters")).not.toBeInTheDocument();
  });

  it("holds form controls a menu could not: a date input keeps its keystrokes", async () => {
    const user = userEvent.setup();
    render(<Fixture />);

    await user.click(screen.getByRole("button", { name: "Filter" }));
    const from = await screen.findByLabelText("From");
    await user.type(from, "2026-08-01");
    expect(from).toHaveValue("2026-08-01");
  });

  it("lets a nested Select open without closing the popover", async () => {
    const user = userEvent.setup();
    render(<Fixture />);

    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.click(await screen.findByRole("combobox", { name: "Status" }));
    expect(await screen.findByRole("option", { name: "Failed" })).toBeInTheDocument();
    expect(screen.getByLabelText("Filters")).toBeInTheDocument();
  });
});
