import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ListX } from "lucide-react";
import { describe, expect, it, vi } from "vitest";

import { EmptyState } from "./empty-state";

describe("EmptyState", () => {
  it("announces a filtered-away result as a status with its title and description", () => {
    render(
      <EmptyState
        role="status"
        icon={<ListX data-testid="icon" />}
        title="No runs match these filters"
        description="Clear the filters to see every run."
      />,
    );
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("No runs match these filters");
    expect(status).toHaveTextContent("Clear the filters to see every run.");
  });

  it("stays silent by default, for a first-run page that announces nothing", () => {
    render(<EmptyState title="No API keys yet" />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("No API keys yet")).toBeInTheDocument();
  });

  it("keeps its icon out of the accessibility tree", () => {
    render(<EmptyState icon={<ListX data-testid="icon" />} title="Nothing here" />);
    expect(screen.getByTestId("icon").closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("offers its actions as working controls", async () => {
    const onClear = vi.fn();
    render(
      <EmptyState
        title="No people match your filters"
        actions={
          <button type="button" onClick={onClear}>
            Clear filters
          </button>
        }
      />,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Clear filters" }));
    expect(onClear).toHaveBeenCalledOnce();
  });

  it("forwards its ref and the rest of its props to the root", () => {
    const ref = createRef<HTMLDivElement>();
    render(<EmptyState ref={ref} data-testid="root" aria-label="Runs" title="No runs" />);
    expect(ref.current).toBe(screen.getByTestId("root"));
    expect(screen.getByTestId("root")).toHaveAttribute("aria-label", "Runs");
  });
});
