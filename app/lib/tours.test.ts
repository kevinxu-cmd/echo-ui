import { describe, expect, it } from "vitest";

import { MAX_TOUR_STEPS, TOURS, nextPresentStep, type TourStep } from "./tours";

const steps: TourStep[] = ["a", "b", "c", "d"].map((target) => ({
  target,
  title: target,
  body: target,
}));

describe("TOURS", () => {
  it.each(Object.entries(TOURS))("%s stays between 2 and MAX_TOUR_STEPS steps", (_, tour) => {
    expect(tour.length).toBeGreaterThanOrEqual(2);
    expect(tour.length).toBeLessThanOrEqual(MAX_TOUR_STEPS);
  });

  it.each(Object.entries(TOURS))("%s never points two steps at one anchor", (_, tour) => {
    const targets = tour.map((step) => step.target);
    expect(new Set(targets).size).toBe(targets.length);
  });
});

describe("nextPresentStep", () => {
  const present = (...ids: string[]) => (target: string) => ids.includes(target);

  it("returns the starting step when its anchor is on screen", () => {
    expect(nextPresentStep(steps, 0, 1, present("a", "b"))).toBe(0);
  });

  it("skips forward past missing anchors", () => {
    expect(nextPresentStep(steps, 1, 1, present("a", "d"))).toBe(3);
  });

  it("skips backward past missing anchors", () => {
    expect(nextPresentStep(steps, 2, -1, present("a", "d"))).toBe(0);
  });

  it("returns null when nothing is left in that direction", () => {
    expect(nextPresentStep(steps, 2, 1, present("a"))).toBeNull();
    expect(nextPresentStep(steps, -1, -1, present("a"))).toBeNull();
    expect(nextPresentStep(steps, 4, 1, present("a"))).toBeNull();
  });
});
