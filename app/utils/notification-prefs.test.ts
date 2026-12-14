import { describe, expect, it } from "vitest";

import {
  DEFAULT_NOTIFICATION_PREFS,
  parseNotificationPrefs,
  type NotificationPrefs,
} from "~/utils/notification-prefs";

const prefs = (over: Partial<NotificationPrefs["channels"]> = {}): NotificationPrefs => ({
  ...DEFAULT_NOTIFICATION_PREFS,
  channels: { ...DEFAULT_NOTIFICATION_PREFS.channels, ...over },
});

describe("parseNotificationPrefs", () => {
  it("falls back whole when the cookie is missing or not an object", () => {
    expect(parseNotificationPrefs(undefined)).toEqual(DEFAULT_NOTIFICATION_PREFS);
    expect(parseNotificationPrefs(null)).toEqual(DEFAULT_NOTIFICATION_PREFS);
    expect(parseNotificationPrefs("in-app")).toEqual(DEFAULT_NOTIFICATION_PREFS);
  });

  it("round-trips a stored preference, off kinds included", () => {
    const stored = prefs({ waiting: "in-app", failed: "off", severeDrift: "off" });
    expect(parseNotificationPrefs(stored)).toEqual(stored);
  });

  it("keeps the readable fields when one is junk", () => {
    const parsed = parseNotificationPrefs({
      channels: { waiting: "off", failed: 7 },
      toastWorkflow: "yes",
    });
    expect(parsed.channels.waiting).toBe("off");
    expect(parsed.channels.failed).toBe("in-app");
    expect(parsed.toastWorkflow).toBe(DEFAULT_NOTIFICATION_PREFS.toastWorkflow);
  });

  it("clamps the retired email channels down to in-app", () => {
    const parsed = parseNotificationPrefs({
      channels: { waiting: "email", failed: "both" },
    });
    expect(parsed.channels.waiting).toBe("in-app");
    expect(parsed.channels.failed).toBe("in-app");
  });

  it("accepts toastWorkflow false, which a truthiness check would drop", () => {
    expect(parseNotificationPrefs({ toastWorkflow: false }).toastWorkflow).toBe(false);
  });
});
