import { render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";

import { MixBar, type MixBarProps, type MixBarSegment } from "./mix-bar";

const SEGMENTS: MixBarSegment[] = [
  {
    key: "failed",
    label: "Failed",
    count: 20,
    color: "var(--accent-red)",
    meta: "8% of finished",
    to: "/audit-logs/workflows?status=failed",
  },
  {
    key: "waiting",
    label: "Waiting",
    count: 20,
    color: "var(--accent-dark-yellow)",
    hatched: true,
  },
  { key: "succeeded", label: "Succeeded", count: 60, color: "var(--accent-green)" },
];

function setup(props: Partial<MixBarProps> = {}) {
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: () => (
        <MixBar ariaLabel="Runs by status, last 7 days" segments={SEGMENTS} {...props} />
      ),
    },
  ]);
  return render(<Stub initialEntries={["/"]} />);
}

function bars(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLElement>("[aria-hidden='true'] > span")];
}

describe("MixBar", () => {
  it("scales every bar against the biggest band so the small ones stay legible", () => {
    const { container } = setup();
    expect(bars(container).map((el) => el.style.width)).toEqual([
      "33.33333333333333%",
      "33.33333333333333%",
      "100%",
    ]);
  });

  it("keeps a band worth almost nothing above a visible floor", () => {
    const { container } = setup({
      segments: [
        { key: "failed", label: "Failed", count: 1, color: "var(--accent-red)" },
        { key: "succeeded", label: "Succeeded", count: 999, color: "var(--accent-green)" },
      ],
    });
    expect(bars(container)[0].style.width).toBe("2%");
  });

  it("omits zero-count rows unless they are marked alwaysShow", () => {
    setup({
      segments: [
        ...SEGMENTS,
        { key: "pending", label: "Pending", count: 0, color: "var(--accent-blue)" },
        {
          key: "cancelled",
          label: "Cancelled",
          count: 0,
          color: "var(--text-muted)",
          alwaysShow: true,
        },
      ],
    });
    expect(screen.queryByLabelText("Pending: 0")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Cancelled: 0")).toBeInTheDocument();
  });

  it("shows the caller's empty copy when every count is zero", () => {
    setup({
      segments: SEGMENTS.map((segment) => ({ ...segment, count: 0 })),
      emptyLabel: "No runs in this period.",
    });
    expect(screen.getByText("No runs in this period.")).toBeInTheDocument();
  });
});
