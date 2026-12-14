import "@testing-library/jest-dom/vitest";
import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Spinner } from "./spinner";

describe("Spinner", () => {
  it("stays out of the accessibility tree without a label", () => {
    const { container } = render(<Spinner />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("announces itself as a status under its label", () => {
    render(<Spinner label="Loading runs" />);
    expect(screen.getByRole("status", { name: "Loading runs" })).toBeInTheDocument();
  });

  it("forwards its ref and passes props through", () => {
    const ref = createRef<SVGSVGElement>();
    render(<Spinner ref={ref} label="Saving" data-testid="spinner" />);
    expect(ref.current).toBe(screen.getByTestId("spinner"));
    expect(ref.current).toBe(screen.getByRole("status", { name: "Saving" }));
  });
});
