import { describe, expect, it } from "vitest";

import { cardArt, CARD_ART_FAMILIES, categoryInk, FAMILY_GRADIENTS, gradientIndexFor } from "./card-art";
import { CARD_CATEGORIES } from "./card-category";

describe("gradientIndexFor", () => {
  it("is stable per id and reaches every variant of every family", () => {
    for (const family of CARD_ART_FAMILIES) {
      expect(gradientIndexFor("mp-x", family)).toBe(gradientIndexFor("mp-x", family));
      const variants = FAMILY_GRADIENTS[family];
      const reached = new Set<number>();
      for (let i = 0; reached.size < variants.length && i < 5000; i += 1) {
        reached.add(gradientIndexFor(`probe-${i}`, family));
      }
      expect([...reached].every((index) => index >= 0 && index < variants.length)).toBe(true);
      expect(reached.size).toBe(variants.length);
    }
  });
});

describe("FAMILY_GRADIENTS", () => {
  it("gives every family its own leading accents", () => {
    const seen = new Map<string, string>();
    for (const family of CARD_ART_FAMILIES) {
      for (const [lead] of FAMILY_GRADIENTS[family]) {
        expect(seen.get(lead) ?? family).toBe(family);
        seen.set(lead, family);
      }
    }
  });
});

describe("cardArt", () => {
  it("softens toward the surface in oklab so a dark surface cannot drag the hue", () => {
    for (const family of CARD_ART_FAMILIES) {
      for (const intensity of ["art", "banner"] as const) {
        const { backgroundImage } = cardArt("mp-x", family, intensity);
        const mixes = [...backgroundImage.matchAll(/color-mix\(in (\w+)/g)].map((m) => m[1]);
        expect(mixes).toEqual(["oklab", "oklab"]);
      }
    }
  });

  it("adds category glow and ink without repainting the family gradient", () => {
    const plain = cardArt("mp-x", "agent-chat", "art");
    expect(plain.streakImage).toBeUndefined();
    expect(plain.categoryInk).toBeUndefined();

    const tagged = cardArt("mp-x", "agent-chat", "art", "finance");
    expect(tagged.backgroundImage).toBe(plain.backgroundImage);
    expect(tagged.accent).toBe(plain.accent);
    expect(tagged.streakImage).toContain("var(--category-finance)");
  });

  it("uses the same ink as the standalone helper on every surface", () => {
    for (const category of CARD_CATEGORIES) {
      for (const intensity of ["art", "banner"] as const) {
        expect(cardArt("mp-x", "workflow", intensity, category).categoryInk).toBe(categoryInk(category));
      }
    }
  });
});
