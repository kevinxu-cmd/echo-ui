// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { StrictMode } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OPEN_REVIEW_STATE } from "./run-toast";
import { RunToastDriver } from "./run-toast-driver";
import { Toaster } from "~/components/ui/organisms/toaster";
import { getToastsSnapshot, resetToasts } from "~/lib/toast-store";
import {
  getPrioritySnapshot,
  onPriorityRefreshRequest,
  resetPriority,
  setPriorityPayload,
} from "~/lib/priority-store";
import type { PriorityItem } from "~/lib/priority-types";
import {
  getTrackedRunsSnapshot,
  resetTrackedRuns,
  trackRun,
} from "~/lib/workflow-run-registry";
import type { RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";

/** Captured SSE handlers, keyed by run id, so a test can drive the stream. */
const streams = vi.hoisted(() => new Map<string, Record<string, (...args: never[]) => void>>());
const navigate = vi.hoisted(() => vi.fn());

vi.mock("~/lib/workflow-run-stream", () => ({
  useRunEventStream: (
    runId: string | null,
    handlers: Record<string, (...args: never[]) => void>,
  ) => {
    if (runId) streams.set(runId, handlers);
  },
}));

vi.mock("react-router", () => ({ useNavigate: () => navigate }));

const filePicker = vi.hoisted(() => ({
  pickWorkflowRunFile: vi.fn(),
  buildWorkflowFileRunInput: vi.fn(),
}));

vi.mock("~/lib/workflow-file-run-input", () => filePicker);

function step(
  id: string,
  nodeId: string,
  status: WorkflowRunStatus,
  nodeType = "agent",
): RunStepDetail {
  return {
    id,
    nodeId,
    nodeType,
    agentId: null,
    agentName: null,
    status,
    inputData: null,
    outputData: null,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    model: null,
    startedAt: null,
    completedAt: null,
    durationMs: null,
  };
}

/** Pushes an event into the run's captured stream handlers. */
function emit(runId: string, handler: string, ...args: unknown[]) {
  act(() => {
    (streams.get(runId) as never as Record<string, (...a: unknown[]) => void>)?.[handler]?.(
      ...args,
    );
  });
}

const priorityItemForRun1: PriorityItem = {
  id: "run:run-1",
  group: "workflow",
  kind: "waiting",
  title: "Support Escalation",
  href: "/workflow/published/w1",
  at: 1,
  runId: "run-1",
};

function track(canMutate = true) {
  act(() => {
    trackRun({
      runId: "run-1",
      workflowName: "Support Escalation",
      traceHrefTemplate: "/workflow/draft/d1?mode=run&run={runId}",
      nodeLabels: { n1: "Fetch customer", n2: "Classify intent" },
      canMutate,
    });
  });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  streams.clear();
  navigate.mockClear();
  resetToasts();
  resetTrackedRuns();
  resetPriority();
  filePicker.pickWorkflowRunFile.mockReset();
  filePicker.buildWorkflowFileRunInput.mockReset();
  fetchMock = vi.fn().mockResolvedValue({ json: async () => ({ ok: true, runId: "run-1" }) });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  act(() => {
    resetToasts();
    resetTrackedRuns();
    resetPriority();
  });
});

function renderDriver() {
  return render(
    <>
      <RunToastDriver />
      <Toaster />
    </>,
  );
}

describe("RunToastDriver", () => {

  it("reports a run in progress, naming the step by its label", () => {
    renderDriver();
    track();
    emit("run-1", "onRunStatus", "run-1", "running", {});
    emit("run-1", "onSteps", "run-1", [step("s1", "n1", "succeeded"), step("s2", "n2", "running")]);

    expect(screen.getByText("Running Support Escalation")).toBeInTheDocument();
    // Node labels come from the registry entry; steps only carry ids.
    expect(screen.getByText("Step 2 of 2 · Classify intent")).toBeInTheDocument();
  });

  it("keeps one toast as the run advances, rather than stacking one per event", () => {
    renderDriver();
    track();
    emit("run-1", "onRunStatus", "run-1", "running", {});
    emit("run-1", "onSteps", "run-1", [step("s1", "n1", "running")]);
    emit("run-1", "onSteps", "run-1", [step("s1", "n1", "succeeded"), step("s2", "n2", "running")]);
    emit("run-1", "onDone", "run-1", "succeeded");

    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Support Escalation finished")).toBeInTheDocument();
  });

  it("offers Approve and Reject while waiting, and submits the waiting step", async () => {
    const user = userEvent.setup();
    renderDriver();
    track();
    emit("run-1", "onSteps", "run-1", [step("s1", "n1", "succeeded"), step("s2", "n2", "waiting", "checkpoint")]);
    emit("run-1", "onRunStatus", "run-1", "waiting", {});

    expect(screen.getByText("Waiting for approval")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Approve" }));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect(fetchMock.mock.calls[0][0]).toBe("/api/workflow-run");
    expect(body.get("intent")).toBe("stepDecision");
    expect(body.get("stepId")).toBe("s2");
    expect(body.get("decision")).toBe("approved");
    // Deciding leaves the toast up; it becomes the running toast again.
    expect(screen.getByRole("listitem")).toBeInTheDocument();
  });

  describe("waiting for a file upload", () => {
    const UPLOAD = {
      filename: "invoice.csv",
      content_type: "text/csv",
      content: "id,total\n1,240",
      encoding: "utf-8" as const,
    };

    function waitForUpload() {
      renderDriver();
      track();
      emit("run-1", "onSteps", "run-1", [
        step("s1", "n1", "succeeded"),
        step("s2", "n2", "waiting", "file_upload"),
      ]);
      emit("run-1", "onRunStatus", "run-1", "waiting", {});
    }

    it("offers Cancel and Upload instead of Reject and Approve", () => {
      waitForUpload();
      expect(screen.getByText("Waiting for upload")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Upload" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Reject" })).toBeNull();
    });

    it("submits the picked file as the waiting step's decision", async () => {
      const user = userEvent.setup();
      const picked = new File(["id,total\n1,240"], "invoice.csv", { type: "text/csv" });
      filePicker.pickWorkflowRunFile.mockResolvedValue(picked);
      filePicker.buildWorkflowFileRunInput.mockResolvedValue(UPLOAD);
      waitForUpload();

      await user.click(screen.getByRole("button", { name: "Upload" }));

      expect(filePicker.buildWorkflowFileRunInput).toHaveBeenCalledWith(picked);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const body = fetchMock.mock.calls[0][1].body as FormData;
      expect(body.get("intent")).toBe("stepDecision");
      expect(body.get("stepId")).toBe("s2");
      expect(body.get("decision")).toBe("approved");
      expect(JSON.parse(String(body.get("file")))).toEqual(UPLOAD);
      // Uploading leaves the toast up; it becomes the running toast again.
      expect(screen.getByRole("listitem")).toBeInTheDocument();
    });

    it("sends nothing when the file picker is dismissed", async () => {
      const user = userEvent.setup();
      filePicker.pickWorkflowRunFile.mockResolvedValue(null);
      waitForUpload();

      await user.click(screen.getByRole("button", { name: "Upload" }));

      expect(filePicker.pickWorkflowRunFile).toHaveBeenCalledTimes(1);
      expect(fetchMock).not.toHaveBeenCalled();
      // Backing out must not wedge the busy guard: a second try still opens the picker.
      await user.click(screen.getByRole("button", { name: "Upload" }));
      expect(filePicker.pickWorkflowRunFile).toHaveBeenCalledTimes(2);
    });

    it("reports a file that cannot be read instead of submitting it", async () => {
      const user = userEvent.setup();
      filePicker.pickWorkflowRunFile.mockResolvedValue(new File(["x"], "huge.bin"));
      filePicker.buildWorkflowFileRunInput.mockRejectedValue(new Error("File is too large (max 10 MB)."));
      waitForUpload();

      await user.click(screen.getByRole("button", { name: "Upload" }));

      expect(await screen.findByText("File is too large (max 10 MB).")).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("cancels the run from Cancel, since an upload step has no reject path", async () => {
      const user = userEvent.setup();
      waitForUpload();

      await user.click(screen.getByRole("button", { name: "Cancel" }));

      const body = fetchMock.mock.calls[0][1].body as FormData;
      expect(body.get("intent")).toBe("cancelRun");
      expect(body.get("runId")).toBe("run-1");
      expect(filePicker.pickWorkflowRunFile).not.toHaveBeenCalled();
    });
  });

  it("cancels through the resource route from the Stop action", async () => {
    const user = userEvent.setup();
    renderDriver();
    track();
    emit("run-1", "onRunStatus", "run-1", "running", {});

    await user.click(screen.getByRole("button", { name: "Stop" }));
    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect(body.get("intent")).toBe("cancelRun");
    expect(body.get("runId")).toBe("run-1");
  });

  it("clears the run from the Priority queue and re-polls once a mutation succeeds", async () => {
    const user = userEvent.setup();
    act(() => {
      setPriorityPayload({
        items: [priorityItemForRun1],
        workflowStatuses: { w1: "waiting" },
      });
    });
    const refreshListener = vi.fn();
    onPriorityRefreshRequest(refreshListener);

    renderDriver();
    track();
    emit("run-1", "onRunStatus", "run-1", "running", {});

    await user.click(screen.getByRole("button", { name: "Stop" }));

    expect(getPrioritySnapshot().items).toEqual([]);
    expect(refreshListener).toHaveBeenCalledTimes(1);
  });

  it("leaves the run in the Priority queue when the mutation fails", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue({
      json: async () => ({ ok: false, error: "Only the run's creator can cancel it." }),
    });
    act(() => {
      setPriorityPayload({
        items: [priorityItemForRun1],
        workflowStatuses: { w1: "waiting" },
      });
    });
    const refreshListener = vi.fn();
    onPriorityRefreshRequest(refreshListener);

    renderDriver();
    track();
    emit("run-1", "onRunStatus", "run-1", "running", {});

    await user.click(screen.getByRole("button", { name: "Stop" }));
    await screen.findByText("Only the run's creator can cancel it.");

    expect(getPrioritySnapshot().items).toEqual([priorityItemForRun1]);
    expect(refreshListener).not.toHaveBeenCalled();
  });

  it("follows the new run when Resume starts one", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue({ json: async () => ({ ok: true, runId: "run-2" }) });
    renderDriver();
    track();
    emit("run-1", "onRunStatus", "run-1", "failed", { error: "Rate limit exceeded", errorNodeId: "n2" });

    expect(screen.getByText("Run failed at Classify intent")).toBeInTheDocument();
    expect(screen.getByText("Rate limit exceeded")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Resume" }));
    // Retry starts a fresh run; tracking has to move with it or the toast would
    // keep reporting the run that already failed.
    expect(getTrackedRunsSnapshot().map((run) => run.runId)).toEqual(["run-2"]);
  });

  it("navigates to the run's trace, resolving the template", async () => {
    const user = userEvent.setup();
    renderDriver();
    track();
    emit("run-1", "onRunStatus", "run-1", "running", {});

    await user.click(screen.getByRole("button", { name: "View trace" }));
    expect(navigate).toHaveBeenCalledWith("/workflow/draft/d1?mode=run&run=run-1");
  });

  it("sends an email approval to the run with the review open, and never approves it", async () => {
    const user = userEvent.setup();
    renderDriver();
    track();
    const email = JSON.stringify({
      format: "email",
      status: "ready",
      to: ["ada@example.com"],
      cc: [],
      subject: "Shipping notice",
      body: "Attached.",
      attachments: [],
      notes: [],
    });
    emit("run-1", "onSteps", "run-1", [{ ...step("s2", "n2", "waiting", "checkpoint"), inputData: email }]);
    emit("run-1", "onRunStatus", "run-1", "waiting", {});

    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Review" }));
    // The state reopens a review the operator already closed on that same run page.
    expect(navigate).toHaveBeenCalledWith("/workflow/draft/d1?mode=run&run=run-1", { state: OPEN_REVIEW_STATE });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never lets a stale Approve decide an email step that started waiting since", async () => {
    renderDriver();
    track();
    emit("run-1", "onSteps", "run-1", [step("s1", "n1", "waiting", "checkpoint")]);
    emit("run-1", "onRunStatus", "run-1", "waiting", {});
    // The button as it was painted, before the toast re-pushes its actions after the next render.
    const staleApprove = getToastsSnapshot()[0].actions.find((action) => action.label === "Approve");
    expect(staleApprove).toBeDefined();

    const email = JSON.stringify({
      format: "email",
      status: "ready",
      to: ["ada@example.com"],
      cc: [],
      subject: "Shipping notice",
      body: "Attached.",
      attachments: [],
      notes: [],
    });
    emit("run-1", "onSteps", "run-1", [
      step("s1", "n1", "succeeded", "checkpoint"),
      { ...step("s2", "n2", "waiting", "checkpoint"), inputData: email },
    ]);
    await act(async () => staleApprove?.onClick());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("omits mutating actions for a viewer who did not start the run", () => {
    renderDriver();
    track(false);
    emit("run-1", "onRunStatus", "run-1", "running", {});

    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
    expect(screen.getByRole("button", { name: "View trace" })).toBeInTheDocument();
  });

  it("survives StrictMode's effect replay, which the dev client renders under", () => {
    // Replaying the unmount cleanup must not read as the user dismissing the
    // toast: that untracked every run the moment its toast mounted.
    render(
      <StrictMode>
        <RunToastDriver />
        <Toaster />
      </StrictMode>,
    );
    track();
    emit("run-1", "onRunStatus", "run-1", "running", {});

    expect(getTrackedRunsSnapshot().map((run) => run.runId)).toEqual(["run-1"]);
    expect(screen.getByText("Running Support Escalation")).toBeInTheDocument();
  });

  it("takes the toast down when the run stops being tracked", () => {
    renderDriver();
    track();
    emit("run-1", "onRunStatus", "run-1", "running", {});
    expect(screen.getByRole("listitem")).toHaveAttribute("data-removed", "false");

    act(() => resetTrackedRuns());

    expect(screen.getByRole("listitem")).toHaveAttribute("data-removed", "true");
  });

  it("untracks the run when its toast is dismissed", async () => {
    const user = userEvent.setup();
    renderDriver();
    track();
    emit("run-1", "onRunStatus", "run-1", "running", {});

    // Dismissing means "stop telling me about this", not "cancel it".
    await user.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(getTrackedRunsSnapshot()).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
