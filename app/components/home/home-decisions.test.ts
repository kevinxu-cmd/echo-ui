import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { attentionRowState, type AttentionRow } from "~/components/home/home-core";
import { getToastsSnapshot, resetToasts } from "~/lib/toast-store";

const postRunAction = vi.fn();
const priorityRunResolved = vi.fn();
const trackRun = vi.fn();
const downloadRunFile = vi.fn();

vi.mock("~/components/workflow/run/run-toast-driver", () => ({ postRunAction: (body: unknown) => postRunAction(body) }));
vi.mock("~/lib/priority-store", () => ({ priorityRunResolved: (id: string) => priorityRunResolved(id) }));
vi.mock("~/lib/workflow-run-registry", () => ({ trackRun: (run: unknown) => trackRun(run) }));
vi.mock("~/components/workflow/run/run-file-preview-panel", () => ({
  downloadRunFile: (id: string, name: string) => downloadRunFile(id, name),
}));

import {
  approveWithUndo,
  getHiddenRowStates,
  resetQuickDecisions,
  sendDecision,
  subscribeQuickDecisions,
  undoApproval,
  UNDO_MS,
} from "./home-decisions";

const ROW: AttentionRow = {
  id: "run:r1",
  kind: "waiting",
  title: "Invoice follow-up",
  href: "/workflow/w1?tab=runs&run=r1",
  at: 1_700_000_000_000,
  runId: "r1",
  createdBy: "me",
  waitingStep: { id: "s1", nodeType: "checkpoint" },
};
const KEY = attentionRowState(ROW);
const APPROVE_BODY = { intent: "stepDecision", runId: "r1", stepId: "s1", decision: "approved" };

function undoToast() {
  return getToastsSnapshot().find((toast) => toast.title === "Approving Invoice follow-up");
}

beforeEach(() => {
  vi.useFakeTimers();
  postRunAction.mockReset().mockResolvedValue({ error: null, runId: "r1" });
  priorityRunResolved.mockReset();
  trackRun.mockReset();
  downloadRunFile.mockReset();
});

afterEach(() => {
  resetQuickDecisions();
  resetToasts();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("approveWithUndo", () => {
  it("hides the row at once and sends the approval only after the undo window", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeQuickDecisions(listener);
    approveWithUndo(ROW, { n1: "Approve reply" });
    expect(getHiddenRowStates().has(KEY)).toBe(true);
    expect(listener).toHaveBeenCalled();
    expect(undoToast()?.actions.map((action) => action.label)).toEqual(["Undo"]);
    expect(undoToast()?.duration).toBe(UNDO_MS);
    // Nothing is sent yet, so the toast is neutral, not a success.
    expect(undoToast()?.tone).toBe("default");

    await vi.advanceTimersByTimeAsync(UNDO_MS - 1);
    expect(postRunAction).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(postRunAction).toHaveBeenCalledWith(APPROVE_BODY);
    expect(priorityRunResolved).toHaveBeenCalledWith("r1");
    expect(trackRun).toHaveBeenCalledWith(expect.objectContaining({ runId: "r1", nodeLabels: { n1: "Approve reply" } }));
    // Sent stays hidden; the toast has gone, and nothing replaced it but the run toast.
    expect(getHiddenRowStates().has(KEY)).toBe(true);
    expect(undoToast()?.dismissed).toBe(true);
    expect(getToastsSnapshot().filter((toast) => !toast.dismissed)).toEqual([]);
    unsubscribe();
  });

  it("cancels the send, brings the row back and tells the caller on Undo", async () => {
    const onUndo = vi.fn();
    approveWithUndo(ROW, {}, onUndo);
    undoToast()!.actions[0].onClick();
    expect(getHiddenRowStates().has(KEY)).toBe(false);
    expect(onUndo).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
    expect(postRunAction).not.toHaveBeenCalled();
  });

  it("does not call the undo callback once the approval was sent or failed", async () => {
    const onUndo = vi.fn();
    postRunAction.mockResolvedValue({ error: "Run is no longer waiting.", runId: null });
    approveWithUndo(ROW, {}, onUndo);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    undoApproval(KEY);
    expect(onUndo).not.toHaveBeenCalled();
  });

  it("restores the row and shows an error when the send fails", async () => {
    postRunAction.mockResolvedValue({ error: "Run is no longer waiting.", runId: null });
    approveWithUndo(ROW);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(getHiddenRowStates().has(KEY)).toBe(false);
    expect(trackRun).not.toHaveBeenCalled();
    expect(getToastsSnapshot().some((toast) => toast.tone === "error" && toast.title === "Run is no longer waiting.")).toBe(
      true,
    );
  });

  it("flushes a pending approval with a beacon when the page is hidden for good", async () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal("navigator", { ...navigator, sendBeacon });
    approveWithUndo(ROW);
    window.dispatchEvent(new Event("pagehide"));
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    const [url, form] = sendBeacon.mock.calls[0] as unknown as [string, FormData];
    expect(url).toBe("/api/workflow-run");
    expect(Object.fromEntries(form.entries())).toEqual(APPROVE_BODY);
    // Not sent a second time when the timer would have fired.
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(postRunAction).not.toHaveBeenCalled();
    expect(getHiddenRowStates().has(KEY)).toBe(true);
  });

  it("ignores a second approve of the same pending row, and an undo of nothing", async () => {
    approveWithUndo(ROW);
    approveWithUndo(ROW);
    undoApproval("missing");
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(postRunAction).toHaveBeenCalledTimes(1);
  });
});

describe("sendDecision", () => {
  it("retries a failed run from where it stopped", async () => {
    const failed: AttentionRow = { ...ROW, kind: "failed", waitingStep: undefined };
    await expect(sendDecision(failed, "retry")).resolves.toBe("sent");
    expect(postRunAction).toHaveBeenCalledWith({ intent: "retryRun", runId: "r1", mode: "resume" });
  });

  it("saves a download to this computer, then tells the step where it went", async () => {
    downloadRunFile.mockResolvedValue(true);
    const row: AttentionRow = { ...ROW, waitingStep: { id: "s2", nodeType: "file_download" } };
    await expect(sendDecision(row, "download", { file: { fileId: "f1", filename: "a.pdf" } })).resolves.toBe("sent");
    expect(downloadRunFile).toHaveBeenCalledWith("f1", "a.pdf");
    expect(postRunAction).toHaveBeenCalledWith({
      intent: "stepDecision",
      runId: "r1",
      stepId: "s2",
      decision: "approved",
      saveTo: JSON.stringify({ kind: "local" }),
    });
  });

  it("does not tell the step anything when the download itself fails", async () => {
    downloadRunFile.mockResolvedValue(false);
    await expect(sendDecision(ROW, "download", { file: { fileId: "f1", filename: "a.pdf" } })).resolves.toBe("failed");
    expect(postRunAction).not.toHaveBeenCalled();
  });

  it("posts the reviewer's comment and edit with a panel approval, and toasts a rejection", async () => {
    await sendDecision(ROW, "approve", { comment: " ok ", editedInput: "edited" });
    expect(postRunAction).toHaveBeenLastCalledWith({ ...APPROVE_BODY, comment: "ok", editedInput: "edited" });
    await sendDecision(ROW, "deny", { editedInput: "ignored" });
    expect(postRunAction).toHaveBeenLastCalledWith({ ...APPROVE_BODY, decision: "rejected" });
    expect(getToastsSnapshot().some((toast) => toast.title === "Rejected")).toBe(true);
  });

  it("reports a failed post without resolving the row", async () => {
    postRunAction.mockResolvedValue({ error: "Nope", runId: null });
    await expect(sendDecision(ROW, "approve")).resolves.toBe("failed");
    expect(priorityRunResolved).not.toHaveBeenCalled();
  });
});
