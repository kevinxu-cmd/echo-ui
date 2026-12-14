import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Skeleton } from "./skeleton";

describe("Skeleton", () => {
  it("stays out of the accessibility tree while its region reports busy", () => {
    render(
      <section aria-busy="true" aria-label="Runs">
        <Skeleton data-testid="bone" />
        <Skeleton shape="circle" />
      </section>,
    );
    const region = screen.getByRole("region", { name: "Runs" });
    expect(region).toHaveAttribute("aria-busy", "true");
    for (const bone of Array.from(region.children)) expect(bone).toHaveAttribute("aria-hidden", "true");
  });

  it("cannot be exposed to assistive tech by a caller", () => {
    render(<Skeleton data-testid="bone" aria-hidden={false} />);
    expect(screen.getByTestId("bone")).toHaveAttribute("aria-hidden", "true");
  });

  it("takes its size from props, and a circle given a width stays round", () => {
    render(
      <>
        <Skeleton data-testid="line" width="40%" height={16} />
        <Skeleton data-testid="circle" shape="circle" width={24} />
      </>,
    );
    expect(screen.getByTestId("line")).toHaveStyle({ width: "40%", height: "16px" });
    expect(screen.getByTestId("circle")).toHaveStyle({ width: "24px", height: "24px" });
  });

  it("forwards its ref to the element", () => {
    const ref = createRef<HTMLSpanElement>();
    render(<Skeleton ref={ref} data-testid="bone" />);
    expect(ref.current).toBe(screen.getByTestId("bone"));
  });
});
