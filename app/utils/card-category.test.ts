import { describe, expect, it } from "vitest";

import { CARD_CATEGORIES, CATEGORY_TAG_TABLE, categoryFromTags, type CardCategory } from "./card-category";

describe("CATEGORY_TAG_TABLE", () => {
  it("assigns every normalised word to exactly one department", () => {
    const owner = new Map<string, CardCategory>();
    for (const category of CARD_CATEGORIES) {
      for (const word of CATEGORY_TAG_TABLE[category]) {
        expect(word).toMatch(/^[a-z0-9]+$/);
        expect(owner.get(word) ?? category).toBe(category);
        owner.set(word, category);
      }
    }
  });
});

describe("categoryFromTags", () => {
  it.each([
    [[], null],
    [["Clinical", "Evidence-based"], null],
    [["COMPLIANCE"], "legal"],
    [["  contracts "], "legal"],
    [["Help Desk"], "support"],
    [["E-Commerce"], "ecommerce"],
    [["Storefront", "Escalations"], "support"],
    [["Escalations", "Storefront"], "support"],
    [["Storefront", "SKU"], "ecommerce"],
    [["Analytics", "Strategy", "Campaigns"], "marketing"],
    [["Contracts", "Payroll"], "legal"],
    [["Payroll", "Contracts"], "legal"],
    [["Valuation", "Sourdough", "Forecasting"], "finance"],
    [["Pipeline", "Revenue", "Negotiation"], "sales"],
    [["Design", "Analysis", "Problem-solving"], "engineering"],
    [["Processes", "SLAs", "Automation"], "operations"],
    [["Copywriting", "Editing", "Narrative"], "marketing"],
    [["Discovery", "Roadmap", "UX"], null],
  ] as [string[], CardCategory | null][])("%j -> %s", (tags, expected) => {
    expect(categoryFromTags(tags)).toBe(expected);
  });
});
