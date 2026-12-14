import { describe, expect, it } from "vitest";

import {
  editEntry,
  forkOffersSourceDraft,
  publishedDraftVerb,
  workflowEditHref,
  type DraftEntryWorkflow,
} from "./workflow-draft-entry-logic";

function workflow(overrides: Partial<DraftEntryWorkflow> = {}): DraftEntryWorkflow {
  return { id: "w1", name: "Triage", createdBy: "owner", sourceDraftId: "d1", ...overrides };
}

describe("publishedDraftVerb", () => {
  it("offers Edit to the owner", () => {
    expect(publishedDraftVerb("owner", "owner")).toBe("edit");
  });

  it("offers Fork to anyone else", () => {
    expect(publishedDraftVerb("owner", "someone-else")).toBe("fork");
  });
});

describe("editEntry", () => {
  it("sends the owner straight back to a source draft that still exists", () => {
    expect(editEntry(workflow(), "owner")).toEqual({ kind: "openDraft", draftId: "d1" });
  });

  it("confirms a new draft when the owner's source draft is gone", () => {
    expect(editEntry(workflow({ sourceDraftId: null }), "owner")).toEqual({ kind: "confirmNewDraft" });
  });

  it("never opens someone else's source draft directly", () => {
    expect(editEntry(workflow(), "someone-else")).toEqual({ kind: "confirmNewDraft" });
  });
});

describe("forkOffersSourceDraft", () => {
  it("offers the source draft to a non-owner while it exists", () => {
    expect(forkOffersSourceDraft(workflow(), "someone-else")).toBe(true);
  });

  it("hides it once the source draft is gone", () => {
    expect(forkOffersSourceDraft(workflow({ sourceDraftId: null }), "someone-else")).toBe(false);
  });

  it("hides it from the owner", () => {
    expect(forkOffersSourceDraft(workflow(), "owner")).toBe(false);
  });
});

describe("workflowEditHref", () => {
  const owned = { id: "w/1", createdBy: "u1", sourceDraftId: "d/1" };

  it("sends the owner into their source draft, focused on the node", () => {
    expect(workflowEditHref(owned, "u1", "a b")).toBe("/workflow/draft/d%2F1?node=a+b");
  });

  it("opens the owner's draft without a node when none is named", () => {
    expect(workflowEditHref(owned, "u1")).toBe("/workflow/draft/d%2F1");
  });

  it("falls back to the published page, where Edit and Fork live, for anyone else", () => {
    expect(workflowEditHref(owned, "u2", "n")).toBe("/workflow/w%2F1");
    expect(workflowEditHref(owned, null, "n")).toBe("/workflow/w%2F1");
  });

  it("falls back to the published page when the source draft is gone", () => {
    expect(workflowEditHref({ ...owned, sourceDraftId: null }, "u1", "n")).toBe("/workflow/w%2F1");
  });

  it("opens the draft on the version the run executed, then the node", () => {
    expect(workflowEditHref({ ...owned, sourceDraftVersionId: "v/7" }, "u1", "a b")).toBe(
      "/workflow/draft/d%2F1?version=v%2F7&node=a+b",
    );
    expect(workflowEditHref({ ...owned, sourceDraftVersionId: "v7" }, "u1")).toBe(
      "/workflow/draft/d%2F1?version=v7",
    );
  });

  it("drops the version for a non-owner, who lands on the published page", () => {
    expect(workflowEditHref({ ...owned, sourceDraftVersionId: "v7" }, "u2", "n")).toBe("/workflow/w%2F1");
  });
});
