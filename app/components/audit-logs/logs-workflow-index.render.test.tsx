import { render, screen } from "@testing-library/react";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub } from "react-router";
import { describe, expect, it, vi } from "vitest";

import type { WorkflowRunRollup } from "~/lib/workflows.mappers";
import { LogsWorkflowIndex } from "./logs-workflow-index";

const T0 = 1_756_304_282_000;

function rollup(over: Partial<WorkflowRunRollup> & { workflowId: string }): WorkflowRunRollup {
  return {
    workflowName: over.workflowId,
    workflowOpenable: true,
    total: 0,
    succeeded: 0,
    failed: 0,
    running: 0,
    waiting: 0,
    cancelled: 0,
    rejected: 0,
    pending: 0,
    lastRunAt: T0,
    medianDurationMs: null,
    ...over,
  };
}

function setup(
  rollups: WorkflowRunRollup[],
  {
    onOpenWorkflow = vi.fn(),
    onPreviewWorkflow = vi.fn(),
    filtersActive = false,
    onClearFilters = vi.fn(),
    unavailable = false,
  }: {
    onOpenWorkflow?: (r: WorkflowRunRollup) => void;
    onPreviewWorkflow?: (r: WorkflowRunRollup) => void;
    filtersActive?: boolean;
    onClearFilters?: () => void;
    unavailable?: boolean;
  } = {},
) {
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: () => (
        <IndexHarness
          rollups={rollups}
          onOpenWorkflow={onOpenWorkflow}
          onPreviewWorkflow={onPreviewWorkflow}
          filtersActive={filtersActive}
          onClearFilters={onClearFilters}
          unavailable={unavailable}
        />
      ),
    },
  ]);
  return {
    ...render(<Stub initialEntries={["/"]} />),
    onOpenWorkflow,
    onPreviewWorkflow,
    onClearFilters,
  };
}

function IndexHarness(props: {
  rollups: WorkflowRunRollup[];
  onOpenWorkflow: (r: WorkflowRunRollup) => void;
  onPreviewWorkflow: (r: WorkflowRunRollup) => void;
  filtersActive: boolean;
  onClearFilters: () => void;
  unavailable: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  return (
    <LogsWorkflowIndex
      {...props}
      workflowRunsHref={(rollup) => `/audit-logs/workflows/${rollup.workflowId}`}
      previewWorkflowId={null}
      selectedWorkflowIds={selected}
      onSelectedWorkflowIdsChange={setSelected}
    />
  );
}

const BROKEN = rollup({
  workflowId: "wf-broken",
  workflowName: "Store Knowledge Sync",
  total: 12,
  failed: 11,
  cancelled: 1,
  medianDurationMs: 28_400,
});
const HEALTHY = rollup({
  workflowId: "wf-healthy",
  workflowName: "Price & Stock Watch",
  total: 18,
  succeeded: 15,
  running: 3,
  medianDurationMs: 4_200,
});

describe("LogsWorkflowIndex", () => {

  it("previews a workflow on a plain click, the way a chat row and a run row do", async () => {
    const user = userEvent.setup();
    const { onPreviewWorkflow } = setup([BROKEN]);
    await user.click(screen.getByRole("link", { name: /Runs of Store Knowledge Sync/ }));
    expect(onPreviewWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({ workflowId: "wf-broken" }),
    );
  });

  it("keeps the drill-down a real link, so a row opens its runs in a new tab", () => {
    setup([BROKEN]);
    expect(screen.getByRole("link", { name: /Runs of Store Knowledge Sync/ })).toHaveAttribute(
      "href",
      "/audit-logs/workflows/wf-broken",
    );
  });

  it("opens the workflow's runs from the row menu", async () => {
    const user = userEvent.setup();
    const { onOpenWorkflow } = setup([BROKEN]);
    await user.click(screen.getByRole("button", { name: /Workflow options: Store Knowledge Sync/ }));
    await user.click(screen.getByRole("menuitem", { name: "Open runs" }));
    expect(onOpenWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({ workflowId: "wf-broken" }),
    );
  });

  it("shows the failure rate only where it says something the counts do not", () => {
    setup([BROKEN]);
    expect(screen.queryByText(/% of finished runs ended badly/)).not.toBeInTheDocument();
  });

  it("shows the failure rate for a workflow that fails only sometimes", () => {
    setup([
      rollup({ workflowId: "wf", workflowName: "Flaky", total: 100, succeeded: 95, failed: 5 }),
    ]);
    expect(screen.getByText("5% of finished runs ended badly")).toBeInTheDocument();
  });

  it("offers to clear filters when a filter emptied the index", async () => {
    const user = userEvent.setup();
    const { onClearFilters } = setup([], { filtersActive: true });
    expect(screen.getByText("No runs match these filters")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(onClearFilters).toHaveBeenCalled();
  });

  it("says it could not ask, rather than that nothing ran, when the endpoint is missing", () => {
    setup([], { unavailable: true });
    expect(screen.getByText("Run history is unavailable")).toBeInTheDocument();
    expect(screen.queryByText("No workflow runs yet")).not.toBeInTheDocument();
  });

  it("does not offer to clear filters when the filters were never the problem", () => {
    setup([], { unavailable: true, filtersActive: true });
    expect(screen.getByText("Run history is unavailable")).toBeInTheDocument();
    expect(screen.queryByText("No runs match these filters")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
  });

  it("says the org has no runs yet when nothing is filtered", () => {
    setup([]);
    expect(screen.getByText("No workflow runs yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
  });
});

describe("LogsWorkflowIndex selection", () => {

  it("ticks a row without opening or previewing the workflow", async () => {
    const user = userEvent.setup();
    const { onOpenWorkflow, onPreviewWorkflow } = setup([BROKEN, HEALTHY]);

    await user.click(screen.getByRole("checkbox", { name: /Runs of Store Knowledge Sync/ }));

    expect(onOpenWorkflow).not.toHaveBeenCalled();
    expect(onPreviewWorkflow).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox", { name: /Runs of Store Knowledge Sync/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("selects every workflow from one select-all", async () => {
    const user = userEvent.setup();
    setup([BROKEN, HEALTHY]);

    await user.click(screen.getByRole("checkbox", { name: "Select all" }));

    for (const name of [/Runs of Store Knowledge Sync/, /Runs of Price & Stock Watch/]) {
      expect(screen.getByRole("checkbox", { name })).toHaveAttribute("aria-checked", "true");
    }
    expect(screen.queryByRole("toolbar", { name: /bulk actions/i })).toBeNull();
  });
});

describe("LogsWorkflowIndex counts", () => {
  it("accounts for every run, so the statuses sum to the total", () => {
    setup([
      rollup({
        workflowId: "wf",
        workflowName: "Price & Stock Watch",
        total: 13,
        succeeded: 10,
        pending: 3,
      }),
    ]);
    expect(screen.getByText("13")).toBeInTheDocument();
    expect(screen.getByText("pending")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });
});
