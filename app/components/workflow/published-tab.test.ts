import { describe, expect, it } from "vitest";

import {
  parseWorkflowPublishedTab,
  resolveWorkflowPublishedTab,
} from "./published-tab";

describe("parseWorkflowPublishedTab", () => {
  it("resolves each known tab value", () => {
    for (const tab of ["overview", "graph", "runs"] as const) {
      expect(parseWorkflowPublishedTab(new URLSearchParams(`tab=${tab}`))).toBe(tab);
    }
  });

  it("still resolves the Graph page's old name, so shared links survive", () => {
    expect(parseWorkflowPublishedTab(new URLSearchParams("tab=how-it-works"))).toBe("graph");
  });

  it("coerces absent, unknown, and malformed values to overview", () => {
    expect(parseWorkflowPublishedTab(new URLSearchParams())).toBe("overview");
    expect(parseWorkflowPublishedTab(new URLSearchParams("tab=nonsense"))).toBe("overview");
    expect(parseWorkflowPublishedTab(new URLSearchParams("tab="))).toBe("overview");
    expect(parseWorkflowPublishedTab(new URLSearchParams("tab=OVERVIEW"))).toBe("overview");
  });

});

describe("resolveWorkflowPublishedTab", () => {
  it("leaves an org workflow's tabs exactly as the URL asks", () => {
    for (const tab of ["overview", "graph", "runs"] as const) {
      expect(
        resolveWorkflowPublishedTab(new URLSearchParams(`tab=${tab}`), { isCommunity: false }),
      ).toBe(tab);
    }
  });

  it("sends a community workflow's ?tab=runs link to Overview", () => {
    expect(
      resolveWorkflowPublishedTab(new URLSearchParams("tab=runs"), { isCommunity: true }),
    ).toBe("overview");
  });

  it("leaves a community workflow's other tabs alone: reading it is the point", () => {
    expect(
      resolveWorkflowPublishedTab(new URLSearchParams("tab=graph"), { isCommunity: true }),
    ).toBe("graph");
    expect(
      resolveWorkflowPublishedTab(new URLSearchParams("tab=how-it-works"), { isCommunity: true }),
    ).toBe("graph");
  });
});
