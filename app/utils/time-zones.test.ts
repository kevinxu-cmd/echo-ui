import { describe, expect, it } from "vitest";

import {
  formatExportDateTime,
  timeZoneOffsetLabel,
  timeZoneLabel,
  timeZoneSelectOptions,
  zonedMidnightMs,
} from "./time-zones";

describe("zonedMidnightMs", () => {
  it("resolves a picked day to midnight in the chosen zone, not the browser's", () => {
    const utc = zonedMidnightMs("2026-09-13", "UTC");
    const taipei = zonedMidnightMs("2026-09-13", "Asia/Taipei");
    const newYork = zonedMidnightMs("2026-09-13", "America/New_York");

    expect(new Date(utc!).toISOString()).toBe("2026-09-13T00:00:00.000Z");
    expect(utc! - taipei!).toBe(8 * 60 * 60 * 1000);
    expect(newYork! - utc!).toBe(4 * 60 * 60 * 1000);
  });

  it("lands on the right side of a DST change", () => {
    const before = zonedMidnightMs("2026-10-30", "America/New_York");
    const after = zonedMidnightMs("2026-11-02", "America/New_York");

    expect(new Date(before!).toISOString()).toBe("2026-10-30T04:00:00.000Z");
    expect(new Date(after!).toISOString()).toBe("2026-11-02T05:00:00.000Z");
  });

  it("returns null for anything that is not a calendar day", () => {
    expect(zonedMidnightMs("2026-09-13T07:00:00.000Z", "UTC")).toBeNull();
    expect(zonedMidnightMs("", "UTC")).toBeNull();
  });
});

describe("timeZoneSelectOptions", () => {
  it("never omits the zone currently selected, so the select cannot render blank", () => {
    const options = timeZoneSelectOptions("Pacific/Chatham");
    expect(options.some((option) => option.value === "Pacific/Chatham")).toBe(true);
  });

  it("lists each zone once", () => {
    const values = timeZoneSelectOptions("UTC").map((option) => option.value);
    expect(values.length).toBe(new Set(values).size);
  });

  it("drops a zone the platform cannot resolve", () => {
    const values = timeZoneSelectOptions("Not/AZone").map((option) => option.value);
    expect(values).not.toContain("Not/AZone");
  });
});

describe("labels", () => {
  it("names the city and its offset", () => {
    expect(timeZoneLabel("Asia/Taipei")).toBe("Taipei (UTC+8)");
    expect(timeZoneOffsetLabel("UTC")).toBe("UTC");
    expect(timeZoneOffsetLabel("Asia/Kolkata")).toBe("UTC+5:30");
    expect(timeZoneOffsetLabel("America/Los_Angeles")).toMatch(/^UTC-\d/);
    expect(timeZoneLabel("UTC")).toBe("UTC");
  });

  it("falls back to the last path segment for a zone not on the list", () => {
    expect(timeZoneLabel("America/Port_of_Spain")).toContain("Port of Spain");
  });
});

describe("formatExportDateTime", () => {
  it("writes a sortable minute-precision stamp in the given zone", () => {
    expect(formatExportDateTime("2026-09-28T10:30:31.533186Z", "Asia/Taipei")).toBe("2026-09-28 18:30");
    expect(formatExportDateTime(Date.UTC(2026, 0, 1, 23, 5), "America/New_York")).toBe("2026-01-01 18:05");
    expect(formatExportDateTime("2026-09-28T00:00:00Z", "UTC")).toBe("2026-09-28 00:00");
  });

  it("falls back to UTC for an unknown zone and blanks a missing or bad value", () => {
    expect(formatExportDateTime("2026-09-28T10:30:00Z", "Not/AZone")).toBe("2026-09-28 10:30");
    expect(formatExportDateTime(null, "UTC")).toBe("");
    expect(formatExportDateTime("nope", "UTC")).toBe("");
  });
});
