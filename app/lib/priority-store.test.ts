import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearPriority,
  dismissPriorityRun,
  getPriorityEpoch,
  getPrioritySnapshot,
  onPriorityRefreshRequest,
  priorityDocumentReviewed,
  priorityRunResolved,
  resetPriority,
  setPriorityPayload,
  subscribePriority,
} from "~/lib/priority-store";
import type { PriorityItem, PriorityPayload } from "~/lib/priority-types";

const item = (id: string, runId?: string): PriorityItem => ({
  id,
  group: runId ? "workflow" : "chats",
  kind: runId ? "waiting" : "severeDrift",
  title: id,
  href: "/x",
  at: 1,
  ...(runId ? { runId } : {}),
});

const payload = (items: PriorityItem[]): PriorityPayload => ({
  items,
  workflowStatuses: { "wf-1": "waiting" },
});

beforeEach(() => resetPriority());

describe("priority store", () => {
  it("is unseeded until the first payload", () => {
    expect(getPrioritySnapshot().seeded).toBe(false);
    setPriorityPayload(payload([item("run:r1", "r1")]));
    expect(getPrioritySnapshot()).toMatchObject({ seeded: true, items: [expect.objectContaining({ id: "run:r1" })] });
  });

  it("keeps the snapshot reference when an identical payload arrives", () => {
    setPriorityPayload(payload([item("run:r1", "r1")]));
    const first = getPrioritySnapshot();
    setPriorityPayload(payload([item("run:r1", "r1")]));
    expect(getPrioritySnapshot()).toBe(first);
  });

  it.each([
    ["href", { href: "/different" }],
    ["at", { at: 999 }],
  ])("publishes a new snapshot when an item's %s changes", (_field, change) => {
    setPriorityPayload(payload([item("run:r1", "r1")]));
    const first = getPrioritySnapshot();
    const listener = vi.fn();
    subscribePriority(listener);
    setPriorityPayload(payload([{ ...item("run:r1", "r1"), ...change }]));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getPrioritySnapshot()).not.toBe(first);
  });

  it("publishes a new snapshot when a waiting step turns out to hold an email, so Home drops its one-click Approve", () => {
    const waiting = { ...item("run:r1", "r1"), waitingStep: { id: "s1", nodeType: "checkpoint" } };
    setPriorityPayload(payload([waiting]));
    const first = getPrioritySnapshot();
    setPriorityPayload(payload([{ ...waiting, waitingStep: { ...waiting.waitingStep, reviewFormat: "email" } }]));
    expect(getPrioritySnapshot()).not.toBe(first);
    expect(getPrioritySnapshot().items[0].waitingStep?.reviewFormat).toBe("email");
  });

  it("drops a dismissed run's items and ignores an unknown run", () => {
    setPriorityPayload(payload([item("run:r1", "r1"), item("run:r2", "r2"), item("chat:c1")]));
    dismissPriorityRun("r1");
    expect(getPrioritySnapshot().items.map((i) => i.id)).toEqual(["run:r2", "chat:c1"]);
    const before = getPrioritySnapshot();
    dismissPriorityRun("nope");
    expect(getPrioritySnapshot()).toBe(before);
  });

  it.each([
    ["r1", ["run:r2"]],
    ["unknown-run", ["run:r1", "run:r2"]],
  ])("a resolved run (%s) drops its rows and always requests a refresh", (runId, remaining) => {
    setPriorityPayload(payload([item("run:r1", "r1"), item("run:r2", "r2")]));
    const refresh = vi.fn();
    onPriorityRefreshRequest(refresh);
    priorityRunResolved(runId);
    expect(getPrioritySnapshot().items.map((i) => i.id)).toEqual(remaining);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("a finished image review drops the document at once; a partial one only re-polls", () => {
    setPriorityPayload(payload([item("doc:d1"), item("doc:d2")]));
    const refresh = vi.fn();
    onPriorityRefreshRequest(refresh);

    priorityDocumentReviewed("d1", false);
    expect(getPrioritySnapshot().items.map((i) => i.id)).toEqual(["doc:d1", "doc:d2"]);

    priorityDocumentReviewed("d1", true);
    expect(getPrioritySnapshot().items.map((i) => i.id)).toEqual(["doc:d2"]);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("clearing empties and un-seeds, so the next session's first poll is a seed, not a delta", () => {
    const epoch = getPriorityEpoch();
    setPriorityPayload(payload([item("run:r1", "r1")]));
    expect(getPriorityEpoch()).toBe(epoch);

    clearPriority();
    expect(getPrioritySnapshot()).toMatchObject({ items: [], workflowStatuses: {}, seeded: false });
    expect(getPriorityEpoch()).toBe(epoch + 1);

    setPriorityPayload(payload([item("run:r2", "r2")]));
    expect(getPrioritySnapshot().seeded).toBe(true);
  });
});
