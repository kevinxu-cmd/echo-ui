import { describe, expect, it } from "vitest";

import {
  WORKFLOW_EMPTY_NODE_KEY_SET,
  workflowNodeKeySetsEqual,
  workflowNodeKeysInRect,
  workflowPruneNodeKeys,
  workflowToggleNodeKey,
} from "./canvas-multi-select";
import type { WireNodeRect } from "./canvas-wire";

const rect = (kind: WireNodeRect["kind"], id: string, x: number, y: number): WireNodeRect => ({
  kind,
  id,
  x,
  y,
  w: 100,
  h: 60,
});

describe("workflowNodeKeysInRect", () => {
  const rects = [
    rect("trigger", "t1", 0, 0),
    rect("agent", "a1", 300, 0),
    rect("human", "h1", 300, 300),
    rect("file_upload", "f1", 600, 600),
  ];

  it("selects every node the marquee covers, of every kind", () => {
    const keys = workflowNodeKeysInRect(rects, { x: -100, y: -100 }, { x: 400, y: 400 });
    expect(keys).toEqual(new Set(["trigger:t1", "agent:a1", "human:h1"]));
  });

  it("normalizes corners — dragging up-left selects the same as down-right", () => {
    const down = workflowNodeKeysInRect(rects, { x: -100, y: -100 }, { x: 400, y: 400 });
    const up = workflowNodeKeysInRect(rects, { x: 400, y: 400 }, { x: -100, y: -100 });
    expect(up).toEqual(down);
  });

  it("counts a node whose edge the marquee merely touches", () => {
    // t1 spans x ∈ [-50, 50]; a marquee ending exactly at -50 reaches it.
    const keys = workflowNodeKeysInRect(rects, { x: -200, y: 0 }, { x: -50, y: 0 });
    expect(keys.has("trigger:t1")).toBe(true);
  });

  it("selects nothing when the marquee covers empty canvas", () => {
    expect(workflowNodeKeysInRect(rects, { x: 1000, y: 1000 }, { x: 1100, y: 1100 }).size).toBe(0);
  });
});

describe("workflowToggleNodeKey", () => {
  it("adds an absent key and removes a present one, without mutating the input", () => {
    const base: ReadonlySet<string> = new Set(["agent:a1"]);
    const withTrigger = workflowToggleNodeKey(base, "trigger:t1");
    expect(withTrigger).toEqual(new Set(["agent:a1", "trigger:t1"]));
    const without = workflowToggleNodeKey(withTrigger, "agent:a1");
    expect(without).toEqual(new Set(["trigger:t1"]));
    expect(base).toEqual(new Set(["agent:a1"]));
  });
});

describe("workflowPruneNodeKeys", () => {
  it("drops keys of nodes that no longer exist", () => {
    const pruned = workflowPruneNodeKeys(new Set(["agent:a1", "agent:gone"]), ["agent:a1"]);
    expect(pruned).toEqual(new Set(["agent:a1"]));
  });

  it("returns the same reference when nothing changed — setters can bail out", () => {
    const prev: ReadonlySet<string> = new Set(["agent:a1"]);
    expect(workflowPruneNodeKeys(prev, ["agent:a1", "human:h1"])).toBe(prev);
    expect(workflowPruneNodeKeys(WORKFLOW_EMPTY_NODE_KEY_SET, [])).toBe(
      WORKFLOW_EMPTY_NODE_KEY_SET,
    );
  });
});

describe("workflowNodeKeySetsEqual", () => {
  it("compares by membership, not identity", () => {
    expect(workflowNodeKeySetsEqual(new Set(["a", "b"]), new Set(["b", "a"]))).toBe(true);
    expect(workflowNodeKeySetsEqual(new Set(["a"]), new Set(["a", "b"]))).toBe(false);
    expect(workflowNodeKeySetsEqual(new Set(["a"]), new Set(["b"]))).toBe(false);
  });
});
