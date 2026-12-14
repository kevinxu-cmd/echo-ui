/**
 * House rules, vendored rather than installed.
 *
 * Each of these was a sentence in CLAUDE.md that only bound whoever happened
 * to read it. As rules they bind everyone - both engineers and every agent -
 * and they say what to do instead, at the line that broke them.
 *
 * See README.md for what each one covers and where it is deliberately off.
 */

import noHardcodedFontSize from "./no-hardcoded-font-size.mjs";
import noHardcodedTracking from "./no-hardcoded-tracking.mjs";
import noRawHexColor from "./no-raw-hex-color.mjs";
import noServerOnlyInBrowser from "./no-server-only-in-browser.mjs";

export default {
  meta: { name: "echo" },
  rules: {
    "no-hardcoded-font-size": noHardcodedFontSize,
    "no-hardcoded-tracking": noHardcodedTracking,
    "no-raw-hex-color": noRawHexColor,
    "no-server-only-in-browser": noServerOnlyInBrowser,
  },
};
