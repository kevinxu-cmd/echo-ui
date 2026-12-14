import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { StatusStrip } from "./status-strip";

function boxes(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLElement>("span > span")];
}

/** What each box says on hover, left to right. */
async function hoverLabels(container: HTMLElement) {
  const user = userEvent.setup();
  const labels: (string | null)[] = [];
  for (const box of boxes(container)) {
    await user.hover(box);
    labels.push((await screen.findByRole("tooltip")).textContent);
  }
  return labels;
}

describe("StatusStrip", () => {

  it("keeps the caller's chronological order, newest on the right", async () => {
    const { container } = render(
      <StatusStrip statuses={["succeeded", "failed", "waiting"]} max={3} />,
    );
    expect(await hoverLabels(container)).toEqual([
      "Succeeded",
      "Failed",
      "Waiting",
    ]);
  });

  it("keeps only the newest `max` runs", async () => {
    const { container } = render(
      <StatusStrip statuses={["failed", "failed", "succeeded"]} max={2} />,
    );
    expect(await hoverLabels(container)).toEqual([
      "Failed",
      "Succeeded",
    ]);
  });
});
