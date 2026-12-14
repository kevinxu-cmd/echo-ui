import { describe, expect, it } from "vitest";

import { agentEditHref, runEditSource, stepEditLinks } from "./run-edit-links";

const workflow = { id: "wf-1", createdBy: "owner", sourceDraftId: "draft-1" };

describe("stepEditLinks", () => {
  it("links the owner's agent step into the draft editor on its node, and to the agent it called", () => {
    expect(
      stepEditLinks({ nodeId: "summarize", nodeType: "agent", agentId: "a-1" }, workflow, "owner"),
    ).toEqual({
      node: "/workflow/draft/draft-1?node=summarize",
      agent: "/agent-library/a-1?edit=1",
    });
  });

  it("links a checkpoint to its node and offers no agent", () => {
    expect(
      stepEditLinks({ nodeId: "approve", nodeType: "checkpoint", agentId: null }, workflow, "owner"),
    ).toEqual({ node: "/workflow/draft/draft-1?node=approve", agent: null });
  });

  it("sends a non-owner to the published page, where Edit and Fork are offered", () => {
    expect(
      stepEditLinks({ nodeId: "approve", nodeType: "checkpoint", agentId: null }, workflow, "someone").node,
    ).toBe("/workflow/wf-1");
  });

  it("offers no node link for control flow the canvas has no node for", () => {
    for (const nodeType of ["loop", "sub_workflow"]) {
      expect(stepEditLinks({ nodeId: "n", nodeType, agentId: null }, workflow, "owner").node).toBeNull();
    }
  });

  it("keeps the agent link when the workflow itself cannot be opened", () => {
    expect(
      stepEditLinks({ nodeId: "summarize", nodeType: "agent", agentId: "a-1" }, null, "owner"),
    ).toEqual({ node: null, agent: "/agent-library/a-1?edit=1" });
  });

  it("encodes ids that are not URL-safe", () => {
    expect(agentEditHref("a/b")).toBe("/agent-library/a%2Fb?edit=1");
    expect(
      stepEditLinks(
        { nodeId: "a b&c", nodeType: "agent", agentId: null },
        { id: "w/1", createdBy: "owner", sourceDraftId: "d/1" },
        "owner",
      ).node,
    ).toBe("/workflow/draft/d%2F1?node=a+b%26c");
  });
});

describe("runEditSource", () => {
  const published = { id: "wf-1", createdBy: "owner", sourceDraftId: "draft-1" };

  it("points step links at the draft version the run executed", () => {
    const source = runEditSource(published, { sourceDraftId: "draft-1", sourceDraftVersionId: "dv-7" });
    expect(
      stepEditLinks({ nodeId: "summarize", nodeType: "agent", agentId: null }, source, "owner").node,
    ).toBe("/workflow/draft/draft-1?version=dv-7&node=summarize");
  });

  it("falls back to the workflow's draft head when the run's draft version is gone", () => {
    const source = runEditSource(published, { sourceDraftId: null, sourceDraftVersionId: null });
    expect(source).toEqual({ ...published, sourceDraftVersionId: null });
    expect(
      stepEditLinks({ nodeId: "summarize", nodeType: "agent", agentId: null }, source, "owner").node,
    ).toBe("/workflow/draft/draft-1?node=summarize");
  });

  it("keeps non-owners on the published page", () => {
    const source = runEditSource(published, { sourceDraftId: "draft-1", sourceDraftVersionId: "dv-7" });
    expect(
      stepEditLinks({ nodeId: "summarize", nodeType: "agent", agentId: null }, source, "viewer").node,
    ).toBe("/workflow/wf-1");
  });
});
