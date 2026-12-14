import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";

import { resolveOverviewWindow } from "~/utils/audit-logs-overview";
import { PeriodControl } from "./period-control";

const NOW = new Date(2026, 7, 31, 12, 0, 0).getTime();

function renderAt(search = "", over: Partial<React.ComponentProps<typeof PeriodControl>> = {}) {
  const Stub = createRoutesStub([
    {
      path: "/audit-logs",
      Component: () => (
        <PeriodControl
          search={new URLSearchParams(search)}
          window={resolveOverviewWindow(new URLSearchParams(search), NOW)}
          now={NOW}
          {...over}
        />
      ),
    },
    { path: "*", Component: () => null },
  ]);
  return render(<Stub initialEntries={[`/audit-logs?${search}`]} />);
}

describe("PeriodControl", () => {

  it("names a custom calendar window on the button", () => {
    renderAt("date_from=2026-08-01&date_to=2026-08-03");
    expect(screen.getByRole("button", { name: "Period" })).toHaveTextContent("Aug 1 - Aug 3");
  });

  it("ticks the active range and links each range with the other params kept and the cursor dropped", async () => {
    const user = userEvent.setup();
    renderAt("range=7d&q=refund&cursor=c9");
    await user.click(screen.getByRole("button", { name: "Period" }));
    const day = await screen.findByRole("menuitem", { name: "Last 24 hours" });
    expect(day.closest("a")).toHaveAttribute("href", "/audit-logs?range=24h&q=refund");
    expect(screen.getByRole("menuitem", { name: "Last 7 days" })).toHaveAttribute("aria-checked", "true");
  });

  it("opens the custom range panel once the menu has closed and stages both bounds until Apply", async () => {
    const user = userEvent.setup();
    renderAt("range=7d");
    await user.click(screen.getByRole("button", { name: "Period" }));
    await user.click(await screen.findByRole("menuitem", { name: "Custom range…" }));
    expect(await screen.findByLabelText("Date from")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
    await user.type(screen.getByLabelText("Date from"), "2026-08-01");
    expect(screen.getByRole("button", { name: "Apply" })).toBeEnabled();
  });
});
