import { describe, expect, it } from "vitest";

import { localHourFor } from "./tz";

describe("localHourFor", () => {
  const instant = Date.UTC(2026, 8, 2, 20, 30);

  it.each([
    [0, 20],
    [-480, 4],
    [420, 13],
  ])("offset %s reads hour %s", (offset, hour) => {
    expect(localHourFor(instant, offset)).toBe(hour);
  });
});
