import { describe, expect, it } from "vitest";

import {
  workflowAllNodeKeys,
  workflowAllNodesExpanded,
  workflowSetNodeExpanded,
  workflowToggleAllExpanded,
} from "~/components/workflow/canvas-expand-all";

const triggers = [{ id: "t1" }];
const agents = [{ id: "a1" }, { id: "a2" }];
const humans = [{ id: "h1" }];

describe("workflowAllNodeKeys", () => {
  it("does not collide across kinds sharing an id", () => {
    expect(workflowAllNodeKeys([{ id: "x" }], [{ id: "x" }], [{ id: "x" }], [])).toEqual([
      "trigger:x",
      "agent:x",
      "human:x",
    ]);
  });
});

describe("workflowAllNodesExpanded", () => {
  const keys = workflowAllNodeKeys(triggers, agents, humans, []);

  it.each([
    ["none", new Set<string>(), false],
    ["some", new Set(["agent:a1"]), false],
    ["all", new Set(keys), true],
    ["all plus a deleted node's stale key", new Set([...keys, "agent:gone"]), true],
  ])("with %s expanded is %s", (_label, expanded, result) => {
    expect(workflowAllNodesExpanded(keys, expanded)).toBe(result);
  });

  it("is false for an empty graph even with a stale set", () => {
    expect(workflowAllNodesExpanded([], new Set(["agent:gone"]))).toBe(false);
  });
});

describe("workflowToggleAllExpanded", () => {
  const keys = workflowAllNodeKeys(triggers, agents, humans, []);

  it.each([
    ["empty", new Set<string>()],
    ["a partial selection", new Set(["agent:a1"])],
  ])("expands everything from %s", (_label, expanded) => {
    expect(workflowToggleAllExpanded(keys, expanded)).toEqual(new Set(keys));
  });

  it("collapses everything when all are expanded", () => {
    expect(workflowToggleAllExpanded(keys, new Set(keys))).toEqual(new Set());
  });

  it("drops keys for nodes that no longer exist", () => {
    const next = workflowToggleAllExpanded(keys, new Set(["agent:gone"]));
    expect(next.has("agent:gone")).toBe(false);
    expect(next).toEqual(new Set(keys));
  });
});

describe("workflowSetNodeExpanded", () => {
  it("adds and removes a key, leaving other keys alone", () => {
    expect(workflowSetNodeExpanded(new Set(["agent:a1"]), "human:h1", true)).toEqual(
      new Set(["agent:a1", "human:h1"]),
    );
    expect(workflowSetNodeExpanded(new Set(["agent:a1", "human:h1"]), "agent:a1", false)).toEqual(
      new Set(["human:h1"]),
    );
  });

  it("returns the same set instance when nothing changes", () => {
    const prev = new Set(["agent:a1"]);
    expect(workflowSetNodeExpanded(prev, "agent:a1", true)).toBe(prev);
    expect(workflowSetNodeExpanded(prev, "agent:a2", false)).toBe(prev);
  });
});
