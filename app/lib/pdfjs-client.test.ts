import { describe, expect, it } from "vitest";

import { bundledCMapUrl } from "./pdfjs-client";

describe("bundledCMapUrl", () => {
  // If a pdf.js upgrade moves its cmaps folder, the glob finds nothing and CJK
  // text in PDF thumbnails silently goes blank again.
  it.each(["UniCNS-UCS2-H", "Adobe-CNS1-UCS2", "UniGB-UCS2-H", "UniJIS-UCS2-H", "UniKS-UCS2-H"])(
    "bundles the %s CMap pdf.js asks for by name",
    (name) => {
      expect(bundledCMapUrl(name)).toMatch(new RegExp(`${name}.*\\.bcmap`));
    },
  );

  it("knows nothing about a CMap pdf.js does not ship", () => {
    expect(bundledCMapUrl("Not-A-CMap")).toBeUndefined();
  });
});
