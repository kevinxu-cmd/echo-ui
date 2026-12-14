import { describe, expect, it } from "vitest";

import { HAS_NO_DESCRIPTION } from "~/lib/marketplace-listing";

describe("which refusal sends somebody to the editor", () => {
  it.each([
    ["This has no description to list it under. Give the build a description of at least 40 characters.", true],
    ["The listing workflow description cannot be published because it contains a link.", false],
    ["The listing blurb cannot be published because it contains an internal identifier.", false],
    ["You can only list a build you own", false],
    ["This workflow uses agents that are not on the marketplace.", false],
  ])("%s -> %s", (message, expected) => {
    expect(HAS_NO_DESCRIPTION.test(message)).toBe(expected);
  });
});
