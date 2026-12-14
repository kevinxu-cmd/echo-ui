import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import type { HomeConsoleData } from "~/components/home/home-console-core";
import type { HomeWorkflowCard } from "~/components/home/home-core";
import type { ToolConnectionEntry } from "~/lib/agents.server";

import { HomeRail } from "./home-rail";

const HOUR = 3_600_000;
// Thursday 2026-11-12 15:30 UTC.
const NOW = Date.UTC(2026, 10, 12, 15, 30);

function consoleData(overrides: Partial<HomeConsoleData> = {}): HomeConsoleData {
  return {
    window: "6h",
    lastVisitMs: null,
    fromMs: NOW - 6 * HOUR,
    toMs: NOW,
    series: { bucketMs: HOUR, items: [] },
    runs: { items: [], truncated: false },
    todaySeries: { bucketMs: HOUR, items: [] },
    orgName: "Acme Logistics",
    connections: [],
    priorityLoaded: true,
    workflowsLoaded: true,
    ...overrides,
  };
}

function workflow(overrides: Partial<HomeWorkflowCard>): HomeWorkflowCard {
  return {
    id: "w",
    name: "W",
    iconName: null,
    graphShape: null,
    triggerKinds: [],
    cronExpression: null,
    cronTimezone: null,
    nodeCount: 1,
    connectorProviders: [],
    lastRunAt: null,
    updatedAt: 0,
    runCount: 0,
    description: "",
    ownedByUser: true,
    publishedByName: null,
    ...overrides,
  };
}

function connection(provider: string, connected: boolean): ToolConnectionEntry {
  return { provider, name: provider, connected } as ToolConnectionEntry;
}

function renderRail(
  props: Partial<Parameters<typeof HomeRail>[0]> = {},
) {
  return render(
    <MemoryRouter>
      <HomeRail
        data={consoleData()}
        workflows={[]}
        now={NOW}
        tzOffsetMinutes={null}
        showQuickActions={false}
        firstReadyAgentId={null}
        {...props}
      />
    </MemoryRouter>,
  );
}

function todayCard(): HTMLElement {
  return screen.getByRole("region", { name: "Today" });
}

describe("HomeRail workspace", () => {
  it("shows the org initial, name and connected apps", () => {
    renderRail({
      data: consoleData({
        connections: [connection("gmail", true), connection("slack", false), connection("drive", true)],
      }),
    });
    expect(screen.getByText("A")).toBeTruthy();
    expect(screen.getByText("Acme Logistics")).toBeTruthy();
    expect(screen.getByText(/2 of 3 apps connected/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Connect" }).getAttribute("href")).toBe("/connections");
  });

  it("hides the apps line when connections failed to load", () => {
    renderRail({ data: consoleData({ connections: null }) });
    expect(screen.queryByText(/ of /)).toBeNull();
    expect(screen.queryByRole("link", { name: "Connect" })).toBeNull();
    expect(screen.getByText("Acme Logistics")).toBeTruthy();
  });

  it("hides the apps line when no apps exist, never reading 0 of 0", () => {
    renderRail({ data: consoleData({ connections: [] }) });
    expect(screen.queryByText(/apps connected/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Connect" })).toBeNull();
    expect(screen.getByText("Acme Logistics")).toBeTruthy();
  });

  it("lets the sparkline give way to the delta pill", () => {
    renderRail();
    const svg = todayCard().querySelector("svg[viewBox='0 0 64 20']");
    expect(svg?.getAttribute("width")).toBeNull();
    expect(svg?.getAttribute("preserveAspectRatio")).toBe("none");
    expect(svg?.getAttribute("class")).toMatch(/\bmin-w-0\b.*\bflex-1\b|\bflex-1\b.*\bmin-w-0\b/);
  });

  it("hides the org tile when the org name failed to load", () => {
    renderRail({ data: consoleData({ orgName: null, connections: [connection("gmail", true)] }) });
    expect(screen.queryByText("A")).toBeNull();
    expect(screen.queryByText("Acme Logistics")).toBeNull();
    expect(screen.getByText(/1 of 1 apps connected/)).toBeTruthy();
  });
});

describe("HomeRail today", () => {
  it("reads Unavailable rather than zeros when the series failed to load", () => {
    renderRail({ data: consoleData({ todaySeries: null }) });
    const card = todayCard();
    expect(within(card).getByText("Unavailable")).toBeTruthy();
    expect(card.textContent).not.toMatch(/0/);
  });

  it("shows the four metrics with signed deltas", () => {
    const todayStart = Date.UTC(2026, 10, 12);
    const yesterdayStart = todayStart - 24 * HOUR;
    renderRail({
      data: consoleData({
        todaySeries: {
          bucketMs: HOUR,
          items: [
            { start: yesterdayStart + HOUR, total: 1, succeeded: 1, failed: 0, running: 0, waiting: 0, cancelled: 0, rejected: 0, pending: 0 },
            { start: todayStart + HOUR, total: 4, succeeded: 2, failed: 2, running: 0, waiting: 0, cancelled: 0, rejected: 0, pending: 0 },
          ],
        },
      }),
    });
    const card = todayCard();
    for (const label of ["Runs", "Succeeded", "Failed", "Waiting"]) {
      expect(within(card).getByText(label)).toBeTruthy();
    }
    // Runs 4 vs 1 yesterday; success rate 50% vs 100%.
    expect(within(card).getByText("+3")).toBeTruthy();
    expect(within(card).getByText("-50 pts")).toBeTruthy();
    expect(within(card).getByText("+2")).toBeTruthy();
    expect(card.querySelectorAll("svg polyline")).toHaveLength(4);
  });

  it("gives every tile a flat pill when there is nothing to compare", () => {
    renderRail();
    const card = todayCard();
    // Succeeded has no finished runs on either day, so no rate: a flat "0 pts", like the others' flat "0".
    expect(card.querySelectorAll("svg.lucide-minus")).toHaveLength(4);
    expect(within(card).getByText("0 pts")).toBeTruthy();
  });

  it("keeps the sparkline peak clear of the top edge", () => {
    const todayStart = Date.UTC(2026, 10, 12);
    renderRail({
      data: consoleData({
        todaySeries: {
          bucketMs: HOUR,
          items: [{ start: todayStart + HOUR, total: 5, succeeded: 0, failed: 5, running: 0, waiting: 0, cancelled: 0, rejected: 0, pending: 0 }],
        },
      }),
    });
    const ys = [...todayCard().querySelectorAll("polyline")].flatMap((line) =>
      (line.getAttribute("points") ?? "").split(" ").map((point) => Number(point.split(",")[1])),
    );
    expect(Math.min(...ys)).toBe(4);
    expect(Math.max(...ys)).toBe(16);
  });
});

describe("HomeRail quick actions", () => {
  it("is hidden until setup is done", () => {
    renderRail({ showQuickActions: false });
    expect(screen.queryByRole("link", { name: /Start a chat/ })).toBeNull();
  });

  it("offers the four setup actions in order", () => {
    renderRail({ showQuickActions: true, firstReadyAgentId: "a1" });
    const section = screen.getByRole("region", { name: "Quick actions" });
    const links = within(section).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("aria-label")?.split(".")[0])).toEqual([
      "Start a chat",
      "Add a file",
      "Create an agent",
      "Build a workflow",
    ]);
    expect(links[1].getAttribute("href")).toBe("/dataroom");
  });
});

describe("HomeRail automations", () => {
  it("lists a scheduled workflow with its cadence", () => {
    renderRail({
      workflows: [
        workflow({ id: "w1", name: "Morning digest", triggerKinds: ["cron"], cronExpression: "0 9 * * *" }),
        workflow({ id: "w2", name: "Manual only", triggerKinds: ["manual"] }),
      ],
    });
    const section = screen.getByRole("region", { name: /Automations/ });
    const row = within(section).getByRole("link", { name: /Morning digest/ });
    expect(row.getAttribute("href")).toBe("/workflow/w1");
    expect(within(row).getByText("Daily 9:00 AM")).toBeTruthy();
    expect(within(section).queryByText("Manual only")).toBeNull();
  });

  it("says so when nothing runs on its own", () => {
    renderRail({ workflows: [workflow({ triggerKinds: ["manual"] })] });
    expect(screen.getByText("No schedules or triggers yet")).toBeTruthy();
  });

  it("reads unavailable, not empty, when the workflow list failed to load", () => {
    renderRail({ data: consoleData({ workflowsLoaded: false }) });
    expect(screen.getByText("Couldn't load automations.")).toBeTruthy();
    expect(screen.queryByText("No schedules or triggers yet")).toBeNull();
  });

  it("draws each row with its workflow's own icon", () => {
    renderRail({
      workflows: [workflow({ id: "w1", name: "Morning digest", iconName: "Newspaper", triggerKinds: ["cron"], cronExpression: "0 9 * * *" })],
    });
    const row = screen.getByRole("link", { name: /Morning digest/ });
    expect(row.querySelector("svg.lucide-newspaper")).not.toBeNull();
  });
});
