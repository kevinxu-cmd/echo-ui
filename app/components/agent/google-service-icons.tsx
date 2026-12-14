/**
 * Official Google product logos (full color) from Google's gstatic CDN.
 * Workspace apps use the 2026 gradient marks; Maps and Contacts use product PNGs.
 */

const GSTATIC = "https://www.gstatic.com/images/branding";

export const GOOGLE_SERVICE_LOGOS: Record<string, string> = {
  google_docs: `${GSTATIC}/productlogos/docs_2026/v2/web/192px.svg`,
  google_calendar: `${GSTATIC}/productlogos/calendar_2026/v2/web/192px.svg`,
  google_maps: `${GSTATIC}/product/2x/maps_96dp.png`,
  google_sheets: `${GSTATIC}/productlogos/sheets_2026/v2/web/192px.svg`,
  google_tasks: `${GSTATIC}/productlogos/tasks_2026/v2/web/192px.svg`,
  google_gmail: `${GSTATIC}/productlogos/gmail_2026/v2/web/192px.svg`,
  google_contacts: `${GSTATIC}/product/2x/contacts_96dp.png`,
};

type GoogleServiceIconProps = {
  /** The Google product's provider id, such as `google_gmail` or `google_calendar`. An id with no logo renders nothing. */
  provider: string;
  /** The width and height, in pixels. */
  size?: number;
  className?: string;
};

/**
 * The full-color logo of a Google product Echo connects to, such as Gmail,
 * Google Docs, or Google Calendar, looked up by its provider id. It renders
 * nothing for a provider it has no logo for.
 *
 * `ProviderIcon` draws this logo for every Google provider, so reach for
 * `ProviderIcon` unless you know the provider is a Google one.
 */
export function GoogleServiceIcon({ provider, size = 20, className }: GoogleServiceIconProps) {
  const src = GOOGLE_SERVICE_LOGOS[provider];
  if (!src) return null;

  return (
    <img
      src={src}
      alt=""
      aria-hidden
      width={size}
      height={size}
      className={className}
      style={{ display: "block", flexShrink: 0 }}
    />
  );
}
