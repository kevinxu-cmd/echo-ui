import { render, screen, within } from "@testing-library/react";
import i18n from "i18next";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";

import type { LogStats } from "~/lib/audit-logs.server";
import type { PriorityItem } from "~/lib/priority-types";
import type { OrgRunStats, RunSummary, WorkflowRunRollup } from "~/lib/workflows.mappers";
import { resolveOverviewWindow } from "~/utils/audit-logs-overview";

import { LogsOverview } from "./logs-overview";

const NOW = new Date(2026, 7, 31, 12, 0, 0).getTime();
const SEARCH = "range=7d";
const WINDOW = resolveOverviewWindow(new URLSearchParams(SEARCH), NOW);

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
    lastRunAt: NOW - 60_000,
    medianDurationMs: null,
    ...over,
  };
}

function run(over: Partial<RunSummary> & { id: string; workflowId: string }): RunSummary {
  return {
    workflowName: "Support Escalation",
    runNumber: 1,
    versionNumber: 1,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "webhook",
    input: null,
    nodeCount: 3,
    succeededCount: 3,
    failedCount: 0,
    durationMs: 4_200,
    totalTokens: 1_200,
    totalCost: null,
    createdBy: "u1",
    createdByName: "Dana Q",
    createdAt: NOW - 3_600_000,
    startedAt: NOW - 3_600_000,
    completedAt: NOW - 3_500_000,
    ...over,
  };
}

function logStats(over: Partial<LogStats> = {}): LogStats {
  return {
    totalChats: 42,
    totalRounds: 310,
    avgAlignmentScore: 71.4,
    driftRounds: 24,
    stableRounds: 280,
    refusalRounds: 6,
    mildDriftRounds: 14,
    moderateDriftRounds: 7,
    severeDriftRounds: 3,
    driftRate: 0.077,
    ...over,
  };
}

const RUN_STATS: OrgRunStats = {
  total: 44,
  succeeded: 30,
  failed: 8,
  running: 2,
  waiting: 3,
  cancelled: 0,
  rejected: 0,
  pending: 0,
  medianDurationMs: 28_400,
};

const BROKEN = rollup({
  workflowId: "wf-broken",
  workflowName: "Store Knowledge Sync",
  total: 12,
  succeeded: 1,
  failed: 10,
  cancelled: 1,
  medianDurationMs: 28_400,
});
const HEALTHY = rollup({
  workflowId: "wf-healthy",
  workflowName: "Price & Stock Watch",
  total: 18,
  succeeded: 15,
  running: 3,
  waiting: 2,
  cancelled: 0,
  rejected: 0,
  pending: 0,
  medianDurationMs: 4_200,
});

const ORG_RUNS: RunSummary[] = [
  run({ id: "r1", workflowId: "wf-broken", workflowName: "Store Knowledge Sync", status: "failed" }),
  run({ id: "r2", workflowId: "wf-broken", workflowName: "Store Knowledge Sync", status: "failed" }),
  run({ id: "r3", workflowId: "wf-healthy", workflowName: "Price & Stock Watch" }),
];

const WAITING_RUNS: RunSummary[] = [
  run({
    id: "r-wait-1",
    workflowId: "wf-healthy",
    workflowName: "Price & Stock Watch",
    status: "waiting",
    runNumber: 7,
    createdAt: NOW - 6 * 60 * 60 * 1000,
    startedAt: NOW - 6 * 60 * 60 * 1000,
    completedAt: null,
  }),
];

const PRIORITY_ITEMS: PriorityItem[] = [
  {
    id: "chat:c-1",
    group: "chats",
    kind: "severeDrift",
    title: "Refund for order 8812",
    href: "/audit-logs/chats/c-1",
    at: NOW - 45 * 60 * 1000,
  },
  {
    id: "chat:c-2",
    group: "chats",
    kind: "assistantRefusal",
    title: "Contract review",
    href: "/audit-logs/chats/c-2",
    at: NOW - 90 * 60 * 1000,
  },
  {
    id: "run:r-wait-1",
    group: "workflow",
    kind: "waiting",
    title: "Price & Stock Watch",
    href: "/workflow/wf-healthy?tab=runs&run=r-wait-1",
    at: NOW - 6 * 60 * 60 * 1000,
    runId: "r-wait-1",
  },
];

const PRIOR_PERIOD = {
  stats: { ...RUN_STATS, total: 38, succeeded: 20, failed: 15, medianDurationMs: 34_100 },
  rollups: null,
  chatStats: logStats({ totalChats: 37, totalRounds: 280, avgAlignmentScore: 68.9 }),
};

const AGENT_STATS = [
  {
    id: "a-1",
    name: "Support Triage",
    stats: logStats({ totalChats: 20, totalRounds: 120, driftRate: 0.28 }),
  },
  {
    id: "a-2",
    name: "Contract Reader",
    stats: logStats({ totalChats: 9, totalRounds: 40, driftRate: 0.04, avgAlignmentScore: 52 }),
  },
];

function setup(over: Partial<React.ComponentProps<typeof LogsOverview>> = {}) {
  const Stub = createRoutesStub([
    {
      path: "/audit-logs",
      Component: () => (
        <LogsOverview
          window={WINDOW}
          now={NOW}
          timeZone="UTC"
          runStats={RUN_STATS}
          rollups={[BROKEN, HEALTHY]}
          attentionRollups={[BROKEN, HEALTHY]}
          periodControl={<button type="button">Last 7 days</button>}
          orgRuns={ORG_RUNS}
          runSeries={null}
          waitingRuns={WAITING_RUNS}
          chatStats={logStats()}
          priorPeriod={PRIOR_PERIOD}
          agentStats={AGENT_STATS}
          priorityItems={PRIORITY_ITEMS}
          everActive={true}
          search={new URLSearchParams(SEARCH)}
          {...over}
        />
      ),
    },
    { path: "*", Component: () => null },
  ]);
  return render(<Stub initialEntries={[`/audit-logs?${SEARCH}`]} />);
}

describe("LogsOverview tiles", () => {

  it("drops the run tiles when nothing ran, rather than showing a row of zeros", () => {
    setup({
      runStats: { ...RUN_STATS, total: 0, succeeded: 0, failed: 0, running: 0, waiting: 0 },
      rollups: [],
      orgRuns: [],
    });
    expect(screen.queryByLabelText(/^Runs /)).toBeNull();
    expect(screen.queryByLabelText(/^Success rate /)).toBeNull();
    expect(screen.getByLabelText(/^Chats /)).toBeInTheDocument();
  });

  it("drops the chat tiles when nobody chatted", () => {
    setup({ chatStats: logStats({ totalChats: 0, totalRounds: 0 }) });
    expect(screen.queryByLabelText(/^Chats /)).toBeNull();
    expect(screen.queryByLabelText(/^Alignment score /)).toBeNull();
    expect(screen.getByLabelText(/^Runs /)).toBeInTheDocument();
  });

  it("drills with the window attached, so the table cannot disagree with the tile", () => {
    setup();
    const href = screen.getByLabelText(/^Chats /).getAttribute("href") ?? "";
    expect(href).toContain("/audit-logs/chats");
    expect(href).toContain("range=7d");
  });
});

describe("LogsOverview attention", () => {
  it("surfaces a waiting run as a clause linking to the unfiltered table, because waiting is now", () => {
    setup();
    const href =
      screen.getByRole("link", { name: "1 run waiting on a person" }).getAttribute("href") ?? "";
    expect(href).toContain("status=waiting");
    expect(href).not.toContain("date_from");
  });

  it("surfaces a failing workflow as a clause linking to the 24h window", () => {
    setup();
    const href =
      screen.getByRole("link", { name: "1 workflow failing in the last 24h" }).getAttribute("href") ?? "";
    expect(href).toContain("range=24h");
  });

  it("surfaces flagged chats as a clause, never showing the internal state name", () => {
    setup();
    expect(screen.getByRole("link", { name: "2 flagged chats in the last 24h" })).toBeInTheDocument();
    expect(screen.queryByText(/severeDrift/)).toBeNull();
  });

  it("drops the whole band when every check is clean", () => {
    setup({ waitingRuns: [], rollups: [HEALTHY], attentionRollups: [HEALTHY], priorityItems: [] });
    expect(screen.queryByText("All clear")).toBeNull();
    for (const chip of ["Nothing waiting", "No failures", "No flagged chats"]) {
      expect(screen.queryByText(chip)).toBeNull();
    }
    expect(screen.queryByRole("link", { name: /waiting on a person/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /workflow.* failing/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /^\d+ flagged chat/ })).toBeNull();
    expect(screen.getByRole("group", { name: "Health stats" })).toBeInTheDocument();
  });
});

describe("LogsOverview empty states", () => {
  const nothing = {
    runStats: { ...RUN_STATS, total: 0, succeeded: 0, failed: 0, running: 0, waiting: 0 },
    rollups: [],
    attentionRollups: [],
    orgRuns: [],
    waitingRuns: [],
    priorityItems: [],
    chatStats: logStats({ totalChats: 0, totalRounds: 0 }),
    agentStats: [],
  };

  it("offers a wider window when the org has history but this period does not", () => {
    setup({ ...nothing, everActive: true });
    expect(
      screen.getByText(`Nothing to audit in ${i18n.t("logs.theLast7Days")}`),
    ).toBeInTheDocument();
    const wider = screen.getByRole("link", { name: i18n.t("logs.last30Days") });
    expect(wider.getAttribute("href")).toContain("range=30d");
    expect(screen.queryByRole("link", { name: /all time/i })).toBeNull();
    expect(screen.queryByRole("link", { name: i18n.t("logs.last7Days") })).toBeNull();
  });

  it("points a never-active org at the two things that would fill this page", () => {
    setup({ ...nothing, everActive: false });
    expect(screen.getByText("No activity to audit yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse workflows" })).toHaveAttribute(
      "href",
      "/workflows",
    );
    expect(screen.queryByRole("link", { name: "Last 30 days" })).toBeNull();
  });

  it("does not claim a first run it never verified", () => {
    setup({ ...nothing, everActive: null });
    expect(screen.queryByText("No activity to audit yet")).toBeNull();
    expect(screen.getByRole("link", { name: "Last 30 days" })).toBeInTheDocument();
  });

  it("shows the waiting run even when the period itself is empty", () => {
    setup({ ...nothing, everActive: true, waitingRuns: WAITING_RUNS });
    expect(screen.getByRole("link", { name: "1 run waiting on a person" })).toBeInTheDocument();
    expect(screen.queryByText(/^Nothing to audit in/)).toBeNull();
  });
});

describe("LogsOverview mix cards", () => {
  it("keeps Failed and Succeeded even at zero, and drills with the window", () => {
    setup();
    const card = screen.getByLabelText("Workflow runs by status");
    const failed = within(card).getByLabelText(/^Failed: /);
    const href = failed.getAttribute("href") ?? "";
    expect(href).toContain("/audit-logs/workflows");
    expect(href).toContain("status=failed");
    expect(href).toContain("range=7d");
    expect(within(card).getByLabelText(/^Succeeded: /)).toBeInTheDocument();
  });

  it("names every Echo state, worst first", () => {
    setup();
    const card = screen.getByLabelText("Chat rounds by state");
    expect(within(card).getByLabelText(/^Severe drift: 3/)).toBeInTheDocument();
    expect(within(card).getByLabelText(/^Moderate drift: 7/)).toBeInTheDocument();
    expect(within(card).getByLabelText(/^Mild drift: 14/)).toBeInTheDocument();
    expect(within(card).getByLabelText(/^Assistant refusal: 6/)).toBeInTheDocument();
    expect(within(card).getByLabelText(/^Stable: 280/)).toBeInTheDocument();
  });
});

describe("LogsOverview ranked lists", () => {
  it("lists the troubled workflows and links each row to its runs", () => {
    setup();
    const card = screen.getByLabelText("Workflows needing attention");
    const rows = within(card).getAllByRole("link");
    expect(rows[0]).toHaveAccessibleName(/Store Knowledge Sync/);
    expect(rows[0].getAttribute("href")).toContain("/audit-logs/workflows/wf-broken");
    expect(rows[0].getAttribute("href")).toContain("range=7d");
  });

  it("leaves the healthy workflows out of the list but keeps their count", () => {
    setup();
    const card = screen.getByLabelText("Workflows needing attention");
    expect(within(card).queryByText(/Contract Reader/)).toBeNull();
    expect(within(card).getByText(/other workflow.* ran clean/)).toBeInTheDocument();
  });

  it("lists drifting agents and links each row to that agent's chats", () => {
    setup();
    const card = screen.getByLabelText("Agents drifting");
    const rows = within(card).getAllByRole("link");
    expect(rows[0]).toHaveAccessibleName(/Support Triage/);
    expect(rows[0].getAttribute("href")).toContain("agent_id=a-1");
    expect(rows[0].getAttribute("href")).toContain("/audit-logs/chats");
  });

  it("says so when nothing ran, instead of drawing an empty table", () => {
    setup({ rollups: [], orgRuns: [], agentStats: [] });
    expect(screen.getByText("No workflow ran in this period.")).toBeInTheDocument();
    expect(screen.getByText("No agent held a chat in this period.")).toBeInTheDocument();
  });

  it("distinguishes 'nothing ran' from 'everything ran clean'", () => {
    setup({
      rollups: [HEALTHY],
      agentStats: [
        { id: "a-2", name: "Contract Reader", stats: logStats({ totalChats: 9, driftRate: 0.04 }) },
      ],
    });
    expect(screen.getByText("Every workflow ran clean.")).toBeInTheDocument();
    expect(screen.getByText("Every agent stayed within range.")).toBeInTheDocument();
  });
});

describe("LogsOverview shell", () => {

  it("reads failing workflows from the 24h rollups, not the period's", () => {
    setup({ rollups: [HEALTHY], attentionRollups: [BROKEN] });
    const href =
      screen.getByRole("link", { name: "1 workflow failing in the last 24h" }).getAttribute("href") ?? "";
    expect(href).toContain("range=24h");
  });

  it("leaves the band clear when the period failed but the last 24h did not", () => {
    setup({ rollups: [BROKEN], attentionRollups: [HEALTHY] });
    expect(screen.queryByRole("link", { name: /workflow.* failing/ })).toBeNull();
    expect(screen.getByLabelText("Workflows needing attention")).toBeInTheDocument();
  });
});

describe("LogsOverview empty period", () => {
  const WIDEST_SEARCH = "range=30d&q=refund&cursor=abc";
  const WIDEST_WINDOW = resolveOverviewWindow(new URLSearchParams(WIDEST_SEARCH), NOW);

  function emptyPeriod() {
    return setup({
      window: WIDEST_WINDOW,
      search: new URLSearchParams(WIDEST_SEARCH),
      runStats: { ...RUN_STATS, total: 0, succeeded: 0, failed: 0, running: 0, waiting: 0 },
      rollups: [],
      attentionRollups: [],
      orgRuns: [],
      waitingRuns: [],
      chatStats: logStats({ totalChats: 0, totalRounds: 0 }),
      agentStats: [],
      priorityItems: [],
      everActive: true,
    });
  }

  it("sends both doors to the sub-item paths, never a tab param", () => {
    emptyPeriod();
    const runs = screen.getByRole("link", { name: "Open workflow logs" });
    const chats = screen.getByRole("link", { name: "Open chat logs" });
    expect(runs.getAttribute("href")).toBe("/audit-logs/workflows?q=refund");
    expect(chats.getAttribute("href")).toBe("/audit-logs/chats?q=refund");
    for (const href of [runs.getAttribute("href"), chats.getAttribute("href")]) {
      expect(href).not.toContain("tab=");
    }
  });

  it("drops the empty window and the cursor but keeps the other filters", () => {
    emptyPeriod();
    const href = screen.getByRole("link", { name: "Open workflow logs" }).getAttribute("href") ?? "";
    const params = new URL(href, "https://x").searchParams;
    expect(params.get("range")).toBeNull();
    expect(params.get("date_from")).toBeNull();
    expect(params.get("date_to")).toBeNull();
    expect(params.get("cursor")).toBeNull();
    expect(params.get("q")).toBe("refund");
  });

  it("offers wider ranges instead of the tables when the ladder has room", () => {
    setup({
      runStats: { ...RUN_STATS, total: 0, succeeded: 0, failed: 0, running: 0, waiting: 0 },
      rollups: [],
      attentionRollups: [],
      orgRuns: [],
      waitingRuns: [],
      chatStats: logStats({ totalChats: 0, totalRounds: 0 }),
      agentStats: [],
      priorityItems: [],
      everActive: true,
    });
    expect(screen.getByRole("link", { name: "Last 30 days" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open workflow logs" })).toBeNull();
  });
});
