import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";

import type { RunSummary } from "~/lib/workflows.mappers";
import type { WorkflowRunsQuery } from "~/utils/audit-logs-tabs";
import { LogsWorkflowsTable } from "./logs-workflows-table";

const T0 = 1_756_304_282_000;

function run(over: Partial<RunSummary> & { id: string }): RunSummary {
  return {
    workflowId: "wf-1",
    workflowName: "Support escalation",
    runNumber: 12,
    versionNumber: 3,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "manual",
    input: null,
    nodeCount: 3,
    succeededCount: 3,
    failedCount: 0,
    durationMs: 900,
    totalTokens: 1200,
    totalCost: 0.004,
    createdBy: "u1",
    createdByName: "Jordan",
    createdAt: T0,
    startedAt: T0,
    completedAt: T0 + 900,
    ...over,
  };
}

const QUERY: WorkflowRunsQuery = { sort: "created_at", order: "desc" };

function table(
  onSelectRun: (r: RunSummary) => void,
  selectedRunId: string | null = null,
  sortPathname = "/audit-logs/workflows",
) {
  const Stub = createRoutesStub([
    {
      path: sortPathname,
      Component: () => (
        <>
          <p>url: {`${useLocation().pathname}${useLocation().search}`}</p>
          <LogsWorkflowsTable
            runs={[run({ id: "run-1" }), run({ id: "run-2", runNumber: 11 })]}
            query={QUERY}
            sortPathname={sortPathname}
            selectedRunId={selectedRunId}
            onSelectRun={onSelectRun}
            selectedRunIds={new Set()}
            onSelectedRunIdsChange={() => {}}
            hasMore={false}
            loadingMore={false}
            onLoadMore={() => {}}
            shownCount={2}
            matchedTotal={2}
            filtersActive={false}
            onClearFilters={() => {}}
          />
        </>
      ),
    },
    { path: "/audit-logs/workflows/run/:runId", Component: () => <p>run detail</p> },
  ]);
  return render(<Stub initialEntries={[sortPathname]} />);
}

describe("LogsWorkflowsTable", () => {
  it("previews on a plain left click instead of navigating", async () => {
    const onSelectRun = vi.fn();
    table(onSelectRun);

    await userEvent.click(screen.getByRole("link", { name: /Run 12 of Support escalation/ }));

    expect(onSelectRun).toHaveBeenCalledTimes(1);
    expect(onSelectRun.mock.calls[0][0].id).toBe("run-1");
    expect(screen.queryByText("run detail")).not.toBeInTheDocument();
  });

  it("opens the run detail on a double click", async () => {
    table(vi.fn());

    await userEvent.dblClick(screen.getByRole("link", { name: /Run 12 of Support escalation/ }));

    expect(await screen.findByText("run detail")).toBeInTheDocument();
  });

  it("links each row to the run page under the workflow runs path", () => {
    table(vi.fn());

    expect(screen.getByRole("link", { name: /Run 12 of Support escalation/ })).toHaveAttribute(
      "href",
      "/audit-logs/workflows/run/run-1",
    );
  });

  it("leaves a modified click to the link, so open-in-new-tab still works", async () => {
    const onSelectRun = vi.fn();
    const user = userEvent.setup();
    table(onSelectRun);
    // The browser opens the new tab, so the click must reach it unprevented.
    // jsdom cannot open one (it logs "Not implemented: navigation"), so the
    // test records what the browser would see and takes the default itself.
    let prevented: boolean | undefined;
    const takeDefault = (event: MouseEvent) => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    };
    window.addEventListener("click", takeDefault);

    try {
      await user.keyboard("{Meta>}");
      await user.click(screen.getByRole("link", { name: /Run 12 of Support escalation/ }));
      await user.keyboard("{/Meta}");
    } finally {
      window.removeEventListener("click", takeDefault);
    }

    expect(onSelectRun).not.toHaveBeenCalled();
    expect(prevented).toBe(false);
  });

  it("flips the active column's direction and opens another on its own default", async () => {
    table(vi.fn());

    await userEvent.click(screen.getByRole("button", { name: "Sort by Started" }));
    expect(
      await screen.findByText("url: /audit-logs/workflows?sort=created_at&order=asc"),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Sort by Workflow" }));
    expect(
      await screen.findByText("url: /audit-logs/workflows?sort=workflow&order=asc"),
    ).toBeInTheDocument();
  });

  it("keeps a sort press inside the one workflow's runs it was pressed in", async () => {
    table(vi.fn(), null, "/audit-logs/workflows/wf-1");

    await userEvent.click(screen.getByRole("button", { name: "Sort by Started" }));

    expect(
      await screen.findByText("url: /audit-logs/workflows/wf-1?sort=created_at&order=asc"),
    ).toBeInTheDocument();
  });
});
