import type { InitOptions } from "i18next";

export const i18nConfig = {
  supportedLngs: ["en", "zh-TW"],
  fallbackLng: "en",
  defaultNS: "common",
  ns: ["common"],
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
} satisfies InitOptions;
