import "@testing-library/jest-dom/vitest";
import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { AvatarGroup } from "./avatar-group";

const PEOPLE = [
  { id: "u1", name: "Ada Lovelace" },
  { id: "u2", name: "Grace Hopper" },
  { id: "u3", name: "Alan Turing" },
  { id: "u4", name: "Katherine Johnson" },
  { id: "u5", name: "Edsger Dijkstra" },
  { id: "u6", name: "Barbara Liskov" },
];

describe("AvatarGroup", () => {
  it("shows the first `max` people and collapses the rest into a +N chip", () => {
    render(<AvatarGroup people={PEOPLE} max={4} aria-label="6 members" />);
    const group = screen.getByRole("group", { name: "6 members" });
    expect(screen.getByText("AL")).toBeInTheDocument();
    expect(screen.getByText("KJ")).toBeInTheDocument();
    expect(screen.queryByText("ED")).not.toBeInTheDocument();
    expect(group).toHaveTextContent(/\+2$/);
  });

  it("has no overflow chip when everyone fits", () => {
    render(<AvatarGroup people={PEOPLE.slice(0, 3)} max={4} />);
    expect(screen.getByText("AT")).toBeInTheDocument();
    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument();
  });

  it("names each person in a tooltip on hover, never a native title", async () => {
    const user = userEvent.setup();
    const { container } = render(<AvatarGroup people={PEOPLE.slice(0, 2)} />);
    expect(container.querySelector("[title]")).toBeNull();
    await user.hover(screen.getByText("GH"));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Grace Hopper");
  });

  it("uses each person's id only as a key, never as a DOM id", () => {
    const { container } = render(<AvatarGroup people={PEOPLE} />);
    expect(container.querySelector("#u1")).toBeNull();
  });

  it("shows initials, or the given initials, per person", () => {
    render(<AvatarGroup people={[{ id: "a", name: "Ada Lovelace" }, { id: "b", name: "x@example.com", initials: "XE" }]} />);
    expect(screen.getByText("AL")).toBeInTheDocument();
    expect(screen.getByText("XE")).toBeInTheDocument();
  });

  it("forwards its ref to the container", () => {
    const ref = createRef<HTMLDivElement>();
    render(<AvatarGroup ref={ref} people={PEOPLE} data-testid="group" />);
    expect(ref.current).toBe(screen.getByTestId("group"));
  });
});
