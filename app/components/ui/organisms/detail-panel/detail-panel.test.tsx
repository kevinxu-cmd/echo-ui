import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { DetailPanel } from "./detail-panel";

function setup(overrides: Partial<Parameters<typeof DetailPanel>[0]> = {}) {
  const onClose = vi.fn();
  render(
    <MemoryRouter>
      <DetailPanel open onClose={onClose} header={{ title: "Contract clause lookup" }} {...overrides}>
        <p>Body</p>
      </DetailPanel>
    </MemoryRouter>,
  );
  return { onClose };
}

describe("DetailPanel", () => {
  it("closes on the X and on Escape", () => {
    const { onClose } = setup();
    fireEvent.click(screen.getByRole("button", { name: /close/i }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("does not close on an Escape already consumed upstream", () => {
    const onDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") event.preventDefault();
    };
    document.addEventListener("keydown", onDocumentKeyDown);
    const { onClose } = setup();
    fireEvent.keyDown(document.body, { key: "Escape", bubbles: true });
    document.removeEventListener("keydown", onDocumentKeyDown);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes a sheet on a scrim press", () => {
    const { onClose } = setup({ mode: "sheet", open: true });
    const scrim = (document.querySelector("aside") as HTMLElement).previousElementSibling as HTMLElement;
    fireEvent.mouseDown(scrim);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([
    [true, true, 1, 1],
    [false, true, 0, 1],
    [true, false, 1, 0],
    [false, false, 0, 0],
  ])("prev/next with hasPrev=%s hasNext=%s fire only when available", (hasPrev, hasNext, prevCalls, nextCalls) => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    setup({ header: { title: "Round", nav: { onPrev, onNext, hasPrev, hasNext } } });
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onPrev).toHaveBeenCalledTimes(prevCalls);
    expect(onNext).toHaveBeenCalledTimes(nextCalls);
  });

  it("moves between tabs with the arrow keys, wrapping, and Home / End", () => {
    const onChange = vi.fn();
    setup({ tabs: { items: ["Overview", "History", "Raw"], active: "Overview", onChange } });
    const [overview, , raw] = screen.getAllByRole("tab");
    fireEvent.keyDown(overview!, { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("History");
    fireEvent.keyDown(overview!, { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith("Raw");
    fireEvent.keyDown(overview!, { key: "End" });
    expect(onChange).toHaveBeenLastCalledWith("Raw");
    expect(document.activeElement).toBe(raw);
    fireEvent.keyDown(raw!, { key: "Home" });
    expect(onChange).toHaveBeenLastCalledWith("Overview");
  });
});
