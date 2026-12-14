/**
 * Priority notification preferences - pure, DOM-free, vitest-covered.
 *
 * Device-scoped like the theme and font prefs, and for the same reason: the
 * cookie keeps the feature inside the BFF with zero schema impact. What is
 * stored is only who gets told about a Priority item, never what qualifies as
 * one - qualification is org-wide and lives in `priority.server.ts`.
 */

/** The states Priority can raise. Mirrors `PriorityKind` in `priority-types`. */
export const NOTIFICATION_KINDS = [
  "waiting",
  "failed",
  "severeDrift",
  "assistantRefusal",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const NOTIFICATION_CHANNELS = ["off", "in-app"] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export type NotificationPrefs = {
  channels: Record<NotificationKind, NotificationChannel>;
  /** Whether a newly-seen workflow item also toasts. Chats never toast. */
  toastWorkflow: boolean;
};

/**
 * In-app everywhere. The bell is the surface this feature was designed around,
 * so every kind starts visible and its row only chooses whether it appears.
 */
export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  channels: {
    waiting: "in-app",
    failed: "in-app",
    severeDrift: "in-app",
    assistantRefusal: "in-app",
  },
  toastWorkflow: true,
};

/** Channel values retired from earlier versions of this preference. */
const RETIRED_CHANNELS = ["email", "both"] as const;

function parseChannel(raw: unknown, kind: NotificationKind): NotificationChannel {
  if (typeof raw !== "string") return DEFAULT_NOTIFICATION_PREFS.channels[kind];
  if ((NOTIFICATION_CHANNELS as readonly string[]).includes(raw)) {
    return raw as NotificationChannel;
  }
  // Clamped rather than rejected: a cookie written while email delivery was
  // still offered should degrade to the nearest legal value, not wipe the rest
  // of the object. `email` and `both` both meant "tell me", so `in-app` is the
  // honest floor.
  if ((RETIRED_CHANNELS as readonly string[]).includes(raw)) return "in-app";
  return DEFAULT_NOTIFICATION_PREFS.channels[kind];
}

/**
 * Always returns a complete object, unlike `parseFontPref`'s null-or-value.
 * A compound preference has no single fallback: one unreadable field should
 * not discard the three beside it, so every field falls back on its own.
 */
export function parseNotificationPrefs(raw: unknown): NotificationPrefs {
  if (raw == null || typeof raw !== "object") return DEFAULT_NOTIFICATION_PREFS;
  const source = raw as { channels?: unknown; toastWorkflow?: unknown };
  const channelSource = (
    source.channels != null && typeof source.channels === "object" ? source.channels : {}
  ) as Record<string, unknown>;

  const channels = {} as Record<NotificationKind, NotificationChannel>;
  for (const kind of NOTIFICATION_KINDS) {
    channels[kind] = parseChannel(channelSource[kind], kind);
  }

  return {
    channels,
    toastWorkflow:
      typeof source.toastWorkflow === "boolean"
        ? source.toastWorkflow
        : DEFAULT_NOTIFICATION_PREFS.toastWorkflow,
  };
}

export function showsInApp(prefs: NotificationPrefs, kind: NotificationKind): boolean {
  return prefs.channels[kind] === "in-app";
}
