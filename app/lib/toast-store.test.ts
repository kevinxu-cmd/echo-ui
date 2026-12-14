import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_TOAST_DURATION,
  MAX_TOASTS,
  dismissToast,
  getToastsSnapshot,
  removeToast,
  resetToasts,
  toast,
} from "./toast-store";

beforeEach(() => {
  resetToasts();
});

describe("toast()", () => {
  it("drops the oldest toasts once the retention cap is passed", () => {
    for (let i = 0; i < MAX_TOASTS + 3; i += 1) toast(`toast ${i}`);
    const snapshot = getToastsSnapshot();
    expect(snapshot).toHaveLength(MAX_TOASTS);
    expect(snapshot[0].title).toBe("toast 3");
  });
});

describe("update by id", () => {
  it("replaces in place rather than enqueueing, keeping stack position", () => {
    toast.loading("Running", { id: "run:1", duration: null });
    toast("unrelated");
    toast.success("Finished", { id: "run:1" });

    const snapshot = getToastsSnapshot();
    expect(snapshot).toHaveLength(2);
    expect(snapshot[0].id).toBe("run:1");
    expect(snapshot[0].title).toBe("Finished");
    expect(snapshot[0].tone).toBe("success");
    expect(snapshot[0].version).toBe(1);
  });

  it("resets fields the update omits instead of merging them", () => {
    toast.loading("Running", {
      id: "run:1",
      duration: null,
      description: "Step 1 of 7",
      actions: [{ label: "Stop", onClick: () => {} }],
    });
    toast.success("Finished", { id: "run:1" });

    const [t] = getToastsSnapshot();
    expect(t.description).toBeNull();
    expect(t.actions).toEqual([]);
    expect(t.duration).toBe(DEFAULT_TOAST_DURATION);
  });

  it("enqueues fresh when the id is not live", () => {
    const id = toast("gone", { id: "run:1" });
    dismissToast(id);
    removeToast(id);
    toast("back", { id: "run:1" });
    expect(getToastsSnapshot().map((t) => t.title)).toEqual(["back"]);
  });

  it("swallows updates addressed to a toast that is already leaving", () => {
    toast("leaving", { id: "run:1" });
    dismissToast("run:1");
    toast("new", { id: "run:1" });
    const snapshot = getToastsSnapshot();
    expect(snapshot).toHaveLength(1);
    expect(snapshot[0].dismissed).toBe(true);
    expect(snapshot[0].title).toBe("leaving");
  });
});

describe("dismiss and remove", () => {
  it("keeps a dismissed toast for its exit transition, then splices it out on remove", () => {
    const id = toast("bye");
    dismissToast(id);
    expect(getToastsSnapshot()).toHaveLength(1);
    expect(getToastsSnapshot()[0].dismissed).toBe(true);
    removeToast(id);
    expect(getToastsSnapshot()).toHaveLength(0);
  });

  it("fires onDismiss exactly once", () => {
    const onDismiss = vi.fn();
    const id = toast("bye", { onDismiss });
    dismissToast(id);
    dismissToast(id);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("dismisses every toast when called with no id", () => {
    toast("a");
    toast("b");
    dismissToast();
    expect(getToastsSnapshot().every((t) => t.dismissed)).toBe(true);
  });
});
