import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { createRoutesStub } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { zhI18n } from "../../../test/zh-i18n";

import type { RunSummary } from "~/lib/workflows.mappers";
import { RunsNeedsYouRow } from "./runs-needs-you-row";

const VIEWER = "user-1";
const WAITING_SINCE = 1_770_000_000_000;

function run(partial: Partial<RunSummary> = {}): RunSummary {
  return {
    id: "run-9",
    workflowId: "wf-1",
    workflowName: "Support escalation",
    runNumber: 4811,
    versionNumber: 1,
    sourceDraftId: "draft-1",
    sourceDraftVersionId: "draft-version-12",
    status: "waiting",
    triggerType: "webhook",
    input: null,
    nodeCount: 5,
    succeededCount: 2,
    failedCount: 0,
    durationMs: null,
    totalTokens: null,
    totalCost: null,
    createdBy: VIEWER,
    createdByName: "Ada",
    createdAt: WAITING_SINCE,
    startedAt: WAITING_SINCE,
    completedAt: null,
    ...partial,
  };
}

function mount(
  props: Partial<Parameters<typeof RunsNeedsYouRow>[0]> = {},
  i18n?: Awaited<ReturnType<typeof zhI18n>>,
): { onDecide: ReturnType<typeof vi.fn> } {
  const onDecide = vi.fn();
  const Stub = createRoutesStub([
    {
      path: "/runs",
      Component: () => (
        <RunsNeedsYouRow
          run={run()}
          question="Approve the refund of $420 to Acme Corp?"
          stepId="step-3"
          waitingSince={WAITING_SINCE}
          nowMs={WAITING_SINCE + 14 * 60_000}
          viewerId={VIEWER}
          busy={false}
          onDecide={onDecide}
          {...props}
        />
      ),
    },
  ]);
  const stub = <Stub initialEntries={["/runs"]} />;
  render(i18n ? <I18nextProvider i18n={i18n}>{stub}</I18nextProvider> : stub);
  return { onDecide };
}

describe("RunsNeedsYouRow", () => {
  it("in zh-TW, says Reject the way the approval card and dialog do", async () => {
    const zh = await zhI18n();
    mount({}, zh);
    expect(screen.getByRole("button", { name: zh.t("workflow.approval.reject") })).toBeInTheDocument();
    expect(zh.t("workflow.approval.reject")).toBe("拒絕");
  });

  it("names the workflow, the run and how long it has waited", () => {
    mount();

    expect(screen.getByText("Support escalation")).toBeInTheDocument();
    expect(screen.getByText("Run 4811 · Webhook · waiting 14m")).toBeInTheDocument();
    expect(screen.getByText("Approve the refund of $420 to Acme Corp?")).toBeInTheDocument();
  });

  it("offers Approve and Reject to the run's creator", async () => {
    const { onDecide } = mount();

    expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));

    expect(onDecide).toHaveBeenCalledWith("run-9", "step-3", "approved");
  });

  it("sends an email approval to its review on the run page instead of deciding it here", () => {
    mount({ reviewFormat: "email" });

    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reject" })).toBeNull();
    expect(screen.getByRole("link", { name: "Review" })).toHaveAttribute("href", "/runs/run-9");
    // Open run would be a second button to the same page.
    expect(screen.queryByRole("link", { name: "Open run" })).toBeNull();
  });

  it("OMITS both decisions for anyone else and says who is holding it", () => {
    mount({ run: run({ createdBy: "someone-else", createdByName: "Ada" }) });

    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reject" })).toBeNull();
    expect(screen.getByText("Waiting on Ada")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open run" })).toBeInTheDocument();
  });

  it("omits the decisions, and any Waiting on line, when the run detail never loaded", () => {
    mount({ stepId: null });

    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reject" })).toBeNull();
    expect(screen.queryByText(/^Waiting on/)).toBeNull();
    expect(screen.getByRole("link", { name: "Open run" })).toBeInTheDocument();
  });

  it("links Open run at the run's own page", () => {
    mount();

    expect(screen.getByRole("link", { name: "Open run" })).toHaveAttribute("href", "/runs/run-9");
  });
});
