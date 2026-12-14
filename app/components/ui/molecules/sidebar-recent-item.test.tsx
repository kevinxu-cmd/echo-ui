import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";

import { SidebarRecentItem } from "./sidebar-recent-item";

describe("SidebarRecentItem", () => {
  it("clicking trailing content does not navigate; the link remains the sole navigation trigger", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/start"]}>
        <Routes>
          <Route
            path="/start"
            element={
              <SidebarRecentItem
                to="/target"
                title="Row"
                trailing={<button aria-label="Row actions">•••</button>}
              />
            }
          />
          <Route path="/target" element={<p>Target page</p>} />
        </Routes>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole("button", { name: "Row actions" }));
    expect(screen.queryByText("Target page")).toBeNull();
    await user.click(screen.getByRole("link", { name: /Row/ }));
    expect(await screen.findByText("Target page")).toBeInTheDocument();
  });
});
