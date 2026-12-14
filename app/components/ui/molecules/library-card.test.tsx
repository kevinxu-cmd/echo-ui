import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TagsCell } from "./library-card";

describe("TagsCell", () => {
  it("renders a dash when empty", () => {
    render(<TagsCell tags={[]} />);
    expect(screen.getByText("-")).toBeInTheDocument();
  });

  it("caps at two pills and counts the rest", () => {
    render(<TagsCell tags={["a", "b", "c"]} />);
    expect(screen.getByText("a")).toBeInTheDocument();
    expect(screen.getByText("b")).toBeInTheDocument();
    expect(screen.queryByText("c")).toBeNull();
    expect(screen.getByText("+1")).toBeInTheDocument();
  });
});
