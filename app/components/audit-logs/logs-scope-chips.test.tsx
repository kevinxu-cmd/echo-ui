// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { ScopeChip } from "~/utils/audit-logs-scope";
import { LogsScopeChips } from "./logs-scope-chips";

const CHIPS: ScopeChip[] = [
  { value: "", label: "All", color: null },
  { value: "failed", label: "Failed", color: "var(--accent-red)" },
  { value: "waiting", label: "Waiting", color: "var(--accent-dark-yellow)" },
];

describe("LogsScopeChips", () => {

  it("reports the clicked slice's value, and the empty string for All", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<LogsScopeChips chips={CHIPS} active="" onChange={onChange} ariaLabel="Run scope" />);

    await user.click(screen.getByRole("button", { name: "Waiting" }));
    expect(onChange).toHaveBeenLastCalledWith("waiting");

    await user.click(screen.getByRole("button", { name: "All" }));
    expect(onChange).toHaveBeenLastCalledWith("");
  });
});
