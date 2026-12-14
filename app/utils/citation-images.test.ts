import { describe, expect, it } from "vitest";

import type { MessageCitation } from "~/types/message";

import { citationImagesFromRaw, splitImageMarkers } from "./citation-images";

describe("splitImageMarkers", () => {
  const withMarkers: MessageCitation[] = [
    { documentName: "a.pdf", images: [{ imageId: "i1", documentId: "d", page: 238, kind: "flowchart", marker: 1 }] },
    { filename: "b.pdf", images: [{ imageId: "i2", documentId: "d", page: 11, kind: "table", marker: 3 }] },
  ];

  it("puts each chosen image where its marker stands and drops the marker text", () => {
    const blocks = splitImageMarkers("Flow [1].\n[img:1]\nTable [2].\n[img:3]\nEnd.", withMarkers);
    expect(blocks.map((b) => b.text)).toEqual(["Flow [1].\n", "Table [2].\n", "End."]);
    expect(blocks.map((b) => b.images.map((img) => [img.imageId, img.filename]))).toEqual([
      [["i1", "a.pdf"]],
      [["i2", "b.pdf"]],
      [],
    ]);
  });

  it("hides unknown markers and a partial marker at the end of a streaming buffer", () => {
    expect(splitImageMarkers("A\n[img:7]\nB [im", withMarkers).map((b) => [b.text, b.images.length])).toEqual([
      ["A\n", 0],
      ["B ", 0],
    ]);
    expect(splitImageMarkers("A\n[img:1]\nB", undefined).flatMap((b) => b.images)).toEqual([]);
  });

  it("leaves text without markers whole", () => {
    expect(splitImageMarkers("One [1].\n\nTwo.", withMarkers)).toEqual([{ text: "One [1].\n\nTwo.", images: [] }]);
  });
});

describe("citationImagesFromRaw", () => {
  it("maps API images and drops malformed entries", () => {
    expect(
      citationImagesFromRaw([{ image_id: "i", document_id: "d", page: 3, kind: "table" }, { page: 1 }]),
    ).toEqual([{ imageId: "i", documentId: "d", page: 3, kind: "table" }]);
    expect(citationImagesFromRaw([])).toBeUndefined();
    expect(citationImagesFromRaw(undefined)).toBeUndefined();
  });
});
