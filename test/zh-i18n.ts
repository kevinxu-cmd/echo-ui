import { createInstance } from "i18next";

import zhCommon from "../public/locales/zh-TW/common.json";

/** A zh-TW instance for an I18nextProvider; the global one the setup file starts stays English. */
export async function zhI18n() {
  const instance = createInstance();
  await instance.init({
    lng: "zh-TW",
    fallbackLng: "en",
    ns: ["common"],
    defaultNS: "common",
    resources: { "zh-TW": { common: zhCommon } },
    interpolation: { escapeValue: false },
  });
  return instance;
}
