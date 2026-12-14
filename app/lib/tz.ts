/**
 * The viewer's timezone, as the browser and the server agree to exchange it.
 *
 * Isomorphic on purpose, and in `lib` rather than in a component module: the
 * cookie name and the hour arithmetic are shared by the browser that writes the
 * cookie (`routes/home.tsx`), the server that reads it (`lib/tz.server.ts`) and
 * the greeting that consumes the result. A component module owning them meant
 * the server helper had to import from `components/`, which is the wrong
 * direction for a dependency to run.
 */

/**
 * Where the browser records its own timezone offset for the server to read.
 *
 * A request carries no clock, so the server has no other way to know what time
 * it is for the viewer. The browser writes its offset once; every render after
 * that, server-side included, can greet them at their own hour.
 *
 * Not httpOnly, by necessity: the browser is the side that writes it.
 */
export const TZ_OFFSET_COOKIE = "echo_tz_offset";

/**
 * The viewer's IANA time zone ("Asia/Taipei"), written by the browser the same
 * way. Dates are formatted in it on the server as well as in the browser, so
 * the server render and the hydrating render print the same calendar day.
 */
export const TZ_COOKIE = "echo_tz";

/**
 * The viewer's local hour, from a UTC instant and their reported offset.
 *
 * `tzOffsetMinutes` is exactly what `Date.prototype.getTimezoneOffset()`
 * returns: the minutes to ADD to local time to reach UTC, so UTC+8 reports
 * -480. Subtracting it and then reading UTC hours lands on the viewer's wall
 * clock without either side depending on the server's own zone.
 */
export function localHourFor(now: number, tzOffsetMinutes: number): number {
  return new Date(now - tzOffsetMinutes * 60_000).getUTCHours();
}
