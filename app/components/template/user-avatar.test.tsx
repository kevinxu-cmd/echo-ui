// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UserAvatar, userInitials } from "./user-avatar";

describe("userInitials", () => {
  it.each([
    [{ firstName: "jordan", lastName: "reyes" }, "JR"],
    [{ firstName: "jordan" }, "J"],
    [{ lastName: "xu" }, "X"],
    [{ email: " sam@example.com " }, "S"],
    [{}, "U"],
  ])("%j → %s", (user, initials) => {
    expect(userInitials(user)).toBe(initials);
  });
});

describe("UserAvatar", () => {
  it("advances to the next source on image error, then to initials once all fail", () => {
    const sources = ["https://cdn.example/stored.png?v=1", "https://sso.example/fallback.png"];
    const { container } = render(<UserAvatar user={{ firstName: "Jordan", lastName: "Reyes" }} sources={sources} />);
    expect(container.querySelector("img")).toHaveAttribute("src", sources[0]);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toHaveAttribute("src", sources[1]);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("JR")).toBeInTheDocument();
  });
});
