import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Callout } from "./callout";

describe("Callout", () => {
  it("interrupts with an alert for a danger message by default", () => {
    render(<Callout tone="danger">Could not reach Google Drive.</Callout>);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not reach Google Drive.");
  });

  it.each(["info", "success", "warning", "neutral"] as const)("is a polite status for %s by default", (tone) => {
    render(<Callout tone={tone}>Saved.</Callout>);
    expect(screen.getByRole("status")).toHaveTextContent("Saved.");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("can be downgraded or silenced for content that was there from the start", () => {
    const { rerender } = render(
      <Callout tone="danger" announce="status">
        Out of date.
      </Callout>,
    );
    expect(screen.getByRole("status")).toBeInTheDocument();
    rerender(
      <Callout tone="danger" announce="off">
        Out of date.
      </Callout>,
    );
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Out of date.")).toBeInTheDocument();
  });

  it("reads its title before its message, and keeps the icon out of the reading", () => {
    render(
      <Callout tone="warning" title="Finish before publishing">
        Add a description.
      </Callout>,
    );
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(/^Finish before publishingAdd a description\.$/);
    expect(status.querySelector("svg")?.closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("keeps a neutral note untinted, with plain ink and a muted icon", () => {
    render(
      <Callout tone="neutral" title="Another workflow is called Invoice Intake">
        It came from a different draft.
      </Callout>,
    );
    const status = screen.getByRole("status");
    expect(status.className).toContain("bg-[var(--bg-secondary)]");
    expect(status.className).not.toMatch(/tint/);
    expect(screen.getByText("Another workflow is called Invoice Intake").className).toContain("text-[var(--text-primary)]");
    expect(status.querySelector("[data-callout-icon]")?.className).toContain("text-[var(--text-muted)]");
  });

  it("drops the icon when given none", () => {
    render(
      <Callout tone="success" icon={null}>
        Published.
      </Callout>,
    );
    expect(screen.getByRole("status").querySelector("svg")).toBeNull();
  });

  it("offers its action as a working control", async () => {
    const onRetry = vi.fn();
    render(
      <Callout
        tone="danger"
        action={
          <button type="button" onClick={onRetry}>
            Retry
          </button>
        }
      >
        Upload failed.
      </Callout>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("forwards its ref and the rest of its props to the root", () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <Callout ref={ref} data-testid="root" id="publish-error">
        Nope.
      </Callout>,
    );
    expect(ref.current).toBe(screen.getByTestId("root"));
    expect(screen.getByTestId("root")).toHaveAttribute("id", "publish-error");
  });
});
