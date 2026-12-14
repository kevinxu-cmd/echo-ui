import type { Decorator, Preview } from "@storybook/react-vite";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import { TooltipProvider } from "../app/components/ui/molecules/tooltip";
import "../app/app.css";
import { i18nConfig } from "../app/i18n";
import enCommon from "../public/locales/en/common.json";
import zhTwCommon from "../public/locales/zh-TW/common.json";
import { withRouter } from "./with-router";

// The real copy in both of the app's languages, so stories read the way the
// product does instead of showing raw translation keys. The bundles are
// imported, not fetched as the app does, so a story never flashes raw keys
// while a request is in flight. `test/setup.ts` initializes the same singleton
// for the story tests, which import this file; re-initializing it there would
// swap the instance out from under them, so only the bundles are added then.
if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({ ...i18nConfig, lng: "en", resources: {} });
}
i18n.addResourceBundle("en", "common", enCommon, true, true);
i18n.addResourceBundle("zh-TW", "common", zhTwCommon, true, true);

/**
 * Switches the language from the Locale toolbar, and sets `lang` on the
 * preview's <html> the way the app's root does. The docs never pass a locale,
 * so their previews stay in English.
 */
const withLocale: Decorator = (Story, context) => {
  const locale = context.globals.locale === "zh-TW" ? "zh-TW" : "en";
  if (i18n.language !== locale) void i18n.changeLanguage(locale);
  document.documentElement.lang = locale;
  return <Story />;
};

/**
 * Mirrors how the app flips dark mode: app.css scopes the dark palette to
 * `:root[data-theme="dark"]`, so we set / clear that attribute on the preview
 * iframe's <html>. Components consume canonical tokens via var(), so the whole
 * surface re-themes without any per-component wiring.
 *
 * Embedded in the docs (the `embed` global), the frame is sized to the story,
 * so the wrapper must not stretch to the viewport: a min-h-screen wrapper
 * would always measure as the frame's own height and the frame could never
 * shrink.
 */
const withTheme: Decorator = (Story, context) => {
  if (context.globals.theme === "dark") {
    document.documentElement.dataset.theme = "dark";
  } else {
    delete document.documentElement.dataset.theme;
  }
  const height = context.globals.embed ? "" : "min-h-screen ";
  return (
    <div className={`chat-type ${height}bg-[var(--bg-primary)] p-6 text-[var(--text-primary)]`}>
      <Story />
    </div>
  );
};

/** The app mounts one TooltipProvider at its root (root.tsx); stories get the same one. */
const withTooltips: Decorator = (Story) => (
  <TooltipProvider>
    <Story />
  </TooltipProvider>
);

const preview: Preview = {
  globalTypes: {
    theme: {
      description: "Echo theme",
      toolbar: {
        title: "Theme",
        icon: "contrast",
        items: [
          { value: "light", title: "Light", icon: "sun" },
          { value: "dark", title: "Dark", icon: "moon" },
        ],
        dynamicTitle: true,
      },
    },
    locale: {
      description: "Interface language",
      toolbar: {
        title: "Locale",
        icon: "globe",
        items: [
          { value: "en", title: "English" },
          { value: "zh-TW", title: "繁體中文" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "light", locale: "en", embed: false },
  // Later decorators wrap earlier ones: the theme wrapper sits outside the
  // router, and the locale is set before anything inside renders.
  decorators: [withRouter, withTheme, withLocale, withTooltips],
  parameters: {
    layout: "fullscreen",
    controls: {
      expanded: true,
      // `color`, `background`, or a name ending in the word, such as
      // `textColor`. Case matters on purpose: a callback such as `onRecolor`
      // is not a color and would otherwise get a color picker and a warning.
      matchers: { color: /^(background|color)$|(Background|Color)$/, date: /^date$|Date$/ },
    },
    options: {
      storySort: {
        order: ["Foundations", "Atoms", "Molecules", "Organisms", "Templates", "Features"],
      },
    },
  },
};

export default preview;
