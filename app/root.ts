// Type-only stand-in for the Echo app's root route. Components read its
// loader data with `useRouteLoaderData<typeof loader>("root")`; the loader
// itself runs on the app's server and is not part of this library.
import type { PanelLayout } from "~/lib/panel-layout";
import type { PinLabel } from "~/lib/pin-types";
import type { FontPref } from "~/utils/font";
import type { LocalePref } from "~/utils/locale";
import type { NotificationPrefs } from "~/utils/notification-prefs";
import type { ThemePref } from "~/utils/theme";

export declare function loader(): Promise<{
  themePref: ThemePref;
  fontPref: FontPref;
  flags: Record<string, boolean>;
  notificationPrefs: NotificationPrefs;
  locale: LocalePref;
  panelLayout: PanelLayout;
  pins: PinLabel[] | null;
  pinOwner: string | null;
  timeZone: string | null;
}>;
