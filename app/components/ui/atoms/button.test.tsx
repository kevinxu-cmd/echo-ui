import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  it("disables and sets aria-busy while loading, blocking clicks", () => {
    const onClick = vi.fn();
    render(
      <Button isLoading aria-busy={false} onClick={onClick}>
        Saving
      </Button>,
    );
    const btn = screen.getByRole("button", { name: /Saving/ });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("guards a disabled asChild link: out of tab order, aria-disabled, clicks suppressed", () => {
    const onClick = vi.fn();
    render(
      <Button asChild disabled onClick={onClick}>
        <a href="/new">New</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "New" });
    expect(link).toHaveAttribute("aria-disabled", "true");
    expect(link).toHaveAttribute("tabindex", "-1");
    fireEvent.click(link);
    expect(onClick).not.toHaveBeenCalled();
  });
});
