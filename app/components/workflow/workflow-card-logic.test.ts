import { describe, expect, it } from "vitest";

import {
  activityLabel,
  compactAge,
  runCountLabel,
  scheduleLabel,
  triggerLabel,
  triggerSummary,
  workflowStatusFor,
} from "./workflow-card-logic";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("triggerLabel", () => {
  it("maps every backend trigger spelling to card copy", () => {
    // "cron" reads as "Schedule" because that is what the editor's trigger
    // picker calls it; the card must not leak the wire spelling.
    expect(triggerLabel("webhook")).toBe("Webhook");
    expect(triggerLabel("cron")).toBe("Schedule");
    expect(triggerLabel("event")).toBe("Event");
    expect(triggerLabel("file_upload")).toBe("File upload");
    expect(triggerLabel("api")).toBe("Endpoint");
  });

  it("falls back to the raw slug for an unknown kind", () => {
    // A trigger type added to the backend must render as something rather
    // than blank out the chip.
    expect(triggerLabel("carrier_pigeon")).toBe("carrier_pigeon");
  });

});

describe("compactAge", () => {
  it("uses minutes, hours, days, months and years", () => {
    expect(compactAge(Date.now() - 5 * MINUTE)).toBe("5m");
    expect(compactAge(Date.now() - 3 * HOUR)).toBe("3h");
    expect(compactAge(Date.now() - 6 * DAY)).toBe("6d");
    expect(compactAge(Date.now() - 70 * DAY)).toBe("2mo");
    expect(compactAge(Date.now() - 400 * DAY)).toBe("1y");
  });

  it("reads 'now' under a minute", () => {
    expect(compactAge(Date.now() - 5 * 1000)).toBe("now");
  });

  it("never renders a negative age for a clock-skewed future timestamp", () => {
    expect(compactAge(Date.now() + 10 * MINUTE)).toBe("now");
  });
});

describe("runCountLabel", () => {
  it("says nothing at all rather than 0 runs", () => {
    expect(runCountLabel(0)).toBeNull();
    expect(runCountLabel(-1)).toBeNull();
  });
});

describe("activityLabel", () => {
  it("reads 'Never run' when there is no last run", () => {
    expect(activityLabel(null, 0)).toBe("Never run");
  });

  it("joins recency and run count", () => {
    expect(activityLabel(Date.now() - 3 * DAY, 12)).toBe("Ran 3d · 12 runs");
  });

  it("omits the count when it is zero but a run timestamp exists", () => {
    expect(activityLabel(Date.now() - HOUR, 0)).toBe("Ran 1h");
  });

});

describe("scheduleLabel", () => {
  it("reads the real seeded weekday cron (range syntax)", () => {
    // `1-5` is a RANGE: the canvas's own parseCronExpression rejects it, but
    // seeded workflows are written this way, so the card must handle it.
    expect(scheduleLabel("0 7 * * 1-5")).toBe("Weekdays 7:00 AM");
  });

  it("reads an hourly cron whose hour field is a wildcard", () => {
    expect(scheduleLabel("0 * * * *")).toBe("Hourly");
  });

  it("reads a daily cron", () => {
    expect(scheduleLabel("0 9 * * *")).toBe("Daily 9:00 AM");
  });

  it("names a single weekday", () => {
    expect(scheduleLabel("30 14 * * 1")).toBe("Mon 2:30 PM");
  });

  it("lists two weekdays", () => {
    expect(scheduleLabel("0 8 * * 1,3")).toBe("Mon, Wed 8:00 AM");
  });

  it("collapses all seven weekdays to daily", () => {
    expect(scheduleLabel("0 8 * * 0-6")).toBe("Daily 8:00 AM");
  });

  it("reads a monthly cron", () => {
    expect(scheduleLabel("0 9 3 * *")).toBe("Day 3 9:00 AM");
  });

  it("handles midnight and noon", () => {
    expect(scheduleLabel("0 0 * * *")).toBe("Daily 12:00 AM");
    expect(scheduleLabel("0 12 * * *")).toBe("Daily 12:00 PM");
  });

  it("falls back to null for anything it cannot read", () => {
    expect(scheduleLabel("*/5 * * * *")).toBeNull();
    expect(scheduleLabel("nonsense")).toBeNull();
    expect(scheduleLabel("0 7 * 3 1")).toBeNull();
    expect(scheduleLabel(null)).toBeNull();
  });
});

describe("triggerSummary", () => {
  it("prefers the real cadence over a bare 'Schedule'", () => {
    expect(triggerSummary(["cron"], "0 7 * * 1-5").label).toBe("Weekdays 7:00 AM");
  });

  it("falls back to 'Schedule' when the cron is unreadable", () => {
    expect(triggerSummary(["cron"], "*/5 * * * *").label).toBe("Schedule");
  });

  it("labels the manual case", () => {
    expect(triggerSummary([], null).label).toBe("Manual");
    // Explicit manual kind reads the same as the no-trigger fallback.
    expect(triggerSummary(["manual"], null).label).toBe("Manual");
  });

  it("counts extra kinds beyond the first", () => {
    expect(triggerSummary(["cron", "webhook"], "0 9 * * *").extraCount).toBe(1);
    expect(triggerSummary(["webhook"], null).extraCount).toBe(0);
  });

});

describe("workflowStatusFor", () => {
  it("defaults to idle for a workflow absent from the map", () => {
    // Covers the window before the first poll lands, and any workflow that
    // has never run - the column must not flicker or show a spinner.
    expect(workflowStatusFor("wf-unseen", {})).toBe("idle");
    expect(workflowStatusFor("wf-unseen", { "wf-1": "running" })).toBe("idle");
  });
});
