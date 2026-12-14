/**
 * One cookie's value out of a `Cookie` header or `document.cookie`, decoded,
 * for cookies the browser writes itself. See `~/lib/tz.server` for why these
 * are not read with react-router's `createCookie`.
 */
export function readRawCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const pair of header.split(";")) {
    const eq = pair.indexOf("=");
    if (eq === -1) continue;
    if (pair.slice(0, eq).trim() !== name) continue;
    const raw = pair.slice(eq + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      // A malformed percent-escape is a corrupt cookie, not a value.
      return null;
    }
  }
  return null;
}
