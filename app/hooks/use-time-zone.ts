import { createContext, useContext, useSyncExternalStore } from "react";

import { browserTimeZone } from "~/utils/time-zones";

/** The zone the browser last reported in its cookie; root provides it from its loader. */
export const ReportedTimeZoneContext = createContext<string | null>(null);

const noSubscription = () => () => {};

/**
 * The time zone to format dates in during render.
 *
 * The server render and the hydrating render both use the reported zone (UTC
 * before the browser has reported one), so they print the same text; React
 * then re-renders with the browser's own zone if that differs.
 */
export function useTimeZone(): string {
  const reported = useContext(ReportedTimeZoneContext) ?? "UTC";
  return useSyncExternalStore(noSubscription, browserTimeZone, () => reported);
}
