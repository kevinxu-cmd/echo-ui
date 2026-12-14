import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { Workflow } from "lucide-react";
import { NavItem } from "./nav-item";

describe("NavItem", () => {
  it("keeps an accessible name and a hover tooltip when collapsed to an icon", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/other"]}>
        <NavItem to="/workflow-builder" icon={<Workflow />} label="Workflow Builder" collapsed />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", { name: "Workflow Builder" });
    await user.hover(link);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Workflow Builder");
  });
});
