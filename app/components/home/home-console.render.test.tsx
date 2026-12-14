import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import i18n from "i18next";
import type { ReactElement } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { HomeConsoleData, LaneRun } from "~/components/home/home-console-core";
import { attentionRowState, type AttentionRow, type HomeWorkflowCard } from "~/components/home/home-core";
import type { RunPreview } from "~/components/home/run-preview-core";
import { serializeReviewPayload } from "~/lib/review-payload";
import type { RunStepDetail } from "~/lib/workflows.mappers";
import { getToastsSnapshot, resetToasts } from "~/lib/toast-store";

import { HomeActivity } from "./home-activity";
import { getHiddenRowStates, resetQuickDecisions } from "./home-decisions";
import { HomeNeedsYou } from "./home-needs-you";
import { HomeReviewPanel, type HomeReviewPanelProps } from "./home-review-panel";

const NOW = 1_700_000_000_000;
const HOUR = 3_600_000;

/**
 * A data router, because Activity reads `useNavigation()` to mark a window
 * switch. `/home` starts hydrated and its loader never settles after that, so
 * a switch stays pending for the assertions.
 */
function renderAt(ui: ReactElement, url = "/") {
  const router = createMemoryRouter(
    [
      { path: "/", element: ui },
      { id: "home", path: "/home", element: ui, loader: () => new Promise(() => {}) },
    ],
    { initialEntries: [url], hydrationData: { loaderData: { home: null } } },
  );
  return render(<RouterProvider router={router} />);
}

function consoleData(overrides: Partial<HomeConsoleData> = {}): HomeConsoleData {
  return {
    window: "6h",
    lastVisitMs: null,
    fromMs: NOW - 6 * HOUR,
    toMs: NOW,
    series: { bucketMs: HOUR, items: [] },
    runs: { items: [], truncated: false },
    todaySeries: null,
    orgName: null,
    connections: null,
    priorityLoaded: true,
    workflowsLoaded: true,
    ...overrides,
  };
}

function run(id: string, overrides: Partial<LaneRun> = {}): LaneRun {
  return {
    id,
    workflowId: "w1",
    workflowName: "Invoice sync",
    status: "succeeded",
    createdAt: NOW - 2 * HOUR,
    startedAt: NOW - 2 * HOUR,
    completedAt: NOW - HOUR,
    ...overrides,
  };
}

const WAITING_ROW: AttentionRow = {
  id: "run:r1",
  kind: "waiting",
  title: "Invoice sync",
  href: "/workflow/w1?tab=runs&run=r1",
  at: NOW - HOUR,
  runId: "r1",
  createdBy: "me",
  waitingStep: { id: "s1", nodeType: "checkpoint" },
};

describe("HomeNeedsYou", () => {
  it("shows the ghost row when nothing needs the viewer", () => {
    renderAt(<HomeNeedsYou rows={[]} now={NOW} selectedRowId={null} onReview={() => {}} />);
    expect(screen.getByText("Nothing needs you")).toBeTruthy();
    expect(screen.getByText("Approvals and failed runs show up here.")).toBeTruthy();
  });

  it("says the queue is unavailable rather than empty when it failed to load", () => {
    renderAt(<HomeNeedsYou rows={[]} unavailable now={NOW} selectedRowId={null} onReview={() => {}} />, "/?window=24h");
    expect(screen.getByText("Couldn't load what needs you.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Try again" }).getAttribute("href")).toBe("/?window=24h");
    expect(screen.queryByText("Nothing needs you")).toBeNull();
  });

  it("reviews a waiting run in place from a whole-row control", () => {
    const onReview = vi.fn();
    renderAt(<HomeNeedsYou rows={[WAITING_ROW]} now={NOW} selectedRowId={null} onReview={onReview} />);
    const control = screen.getByRole("button", { name: "Review Invoice sync, Waiting for your approval" });
    // The overlay is the row's own child, not inside the visible face.
    const li = control.parentElement!;
    expect(li.tagName).toBe("LI");
    expect(control.className).toMatch(/\babsolute inset-0\b/);
    // One target per row: the visible Review is decoration, never its own control.
    expect(within(li).getAllByRole("button")).toEqual([control]);
    expect(within(li).queryByRole("link")).toBeNull();
    fireEvent.click(control);
    expect(onReview).toHaveBeenCalledWith("run:r1");
    const face = within(li).getByText("Review");
    expect(face.tagName).toBe("SPAN");
    expect(face.closest("[aria-hidden='true']")).toBe(face);
    expect(face.className).toContain("pointer-events-none");
    expect(face.className).not.toMatch(/\b(border|shadow|hover:bg)/);
  });

  it("links a row that cannot be reviewed in place across the whole row", () => {
    const row: AttentionRow = { ...WAITING_ROW, id: "agent:a1", kind: "preparing", runId: undefined, waitingStep: undefined, href: "/agent-library/a1" };
    renderAt(<HomeNeedsYou rows={[row]} now={NOW} selectedRowId={null} onReview={() => {}} />);
    const control = screen.getByRole("link", { name: /^Open Invoice sync, / });
    expect(control.getAttribute("href")).toBe("/agent-library/a1");
    const li = control.parentElement!;
    expect(li.tagName).toBe("LI");
    expect(control.className).toMatch(/\babsolute inset-0\b/);
    expect(within(li).getAllByRole("link")).toEqual([control]);
    expect(within(li).queryByRole("button")).toBeNull();
    expect(within(li).getByText("Open").getAttribute("aria-hidden")).toBe("true");
  });
});

const NO_WORKFLOWS: HomeWorkflowCard[] = [];

function bucket(start: number, counts: Partial<Record<"succeeded" | "failed" | "running" | "waiting", number>>) {
  const b = { succeeded: 0, failed: 0, running: 0, waiting: 0, ...counts };
  return { start, total: b.succeeded + b.failed + b.running + b.waiting, cancelled: 0, rejected: 0, pending: 0, ...b };
}

describe("HomeNeedsYou quick actions", () => {
  afterEach(() => {
    resetQuickDecisions();
    resetToasts();
  });

  const needsYou = (rows: AttentionRow[], onReview = vi.fn(), viewerId: string | null = "me") =>
    renderAt(<HomeNeedsYou rows={rows} now={NOW} selectedRowId={null} onReview={onReview} viewerId={viewerId} />);

  it("gives a waiting approval an Approve button beside the row control, above its overlay", () => {
    const onReview = vi.fn();
    needsYou([WAITING_ROW], onReview);
    const overlay = screen.getByRole("button", { name: "Review Invoice sync, Waiting for your approval" });
    const approve = screen.getByRole("button", { name: "Approve Invoice sync" });
    const li = overlay.parentElement!;
    // Two tab stops: the row, then its button, both direct parts of the row.
    expect(within(li).getAllByRole("button")).toEqual([overlay, approve]);
    expect(approve.closest("[aria-hidden='true']")).toBeNull();
    expect(approve.className).toMatch(/\brelative\b.*\bz-10\b/);
    expect(approve.className).not.toContain("group-hover");
    // The row's hover tint stands down while the pointer is on the button.
    expect(li.className).toContain("[&:hover:not(:has([data-quick-action]:hover))]:bg-[var(--bg-hover)]");
    expect(li.className).toContain("has-[[data-row-control]:focus-visible]");
    fireEvent.click(approve);
    expect(onReview).not.toHaveBeenCalled();
    // Hidden at once, with an Undo toast; the send waits out the window.
    expect(getHiddenRowStates().has(attentionRowState(WAITING_ROW))).toBe(true);
    const undo = getToastsSnapshot().find((toast) => toast.title === "Approving Invoice sync");
    expect(undo?.actions[0].label).toBe("Undo");
    undo!.actions[0].onClick();
    expect(getHiddenRowStates().has(attentionRowState(WAITING_ROW))).toBe(false);
  });

  it("offers Upload, Download and Retry where one click finishes the wait", () => {
    needsYou([
      { ...WAITING_ROW, id: "run:u", runId: "u", title: "Booking", waitingStep: { id: "s", nodeType: "file_upload" } },
      { ...WAITING_ROW, id: "run:d", runId: "d", title: "Statements", waitingStep: { id: "s", nodeType: "file_download" } },
      { ...WAITING_ROW, id: "run:f", runId: "f", title: "Rates", kind: "failed", waitingStep: undefined },
    ]);
    expect(screen.getByRole("button", { name: "Upload Booking" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Download Statements" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry Rates" })).toBeTruthy();
  });

  it("opens the panel when a download's file is not known yet", () => {
    const onReview = vi.fn();
    needsYou(
      [{ ...WAITING_ROW, id: "run:d", runId: "d", title: "Statements", waitingStep: { id: "s", nodeType: "file_download" } }],
      onReview,
    );
    fireEvent.click(screen.getByRole("button", { name: "Download Statements" }));
    expect(onReview).toHaveBeenCalledWith("run:d");
  });

  it("keeps a text label for agent inputs and for runs the viewer cannot act on", () => {
    needsYou([
      { ...WAITING_ROW, id: "run:a", runId: "a", title: "Clauses", waitingStep: { id: "s", nodeType: "agent" } },
      { ...WAITING_ROW, id: "run:o", runId: "o", title: "Theirs", createdBy: "someone-else" },
    ]);
    const inputs = screen.getByRole("button", { name: "Add inputs Clauses, Needs your input" });
    expect(within(inputs.parentElement!).getAllByRole("button")).toEqual([inputs]);
    expect(within(inputs.parentElement!).getByText("Add inputs").closest("[aria-hidden='true']")).toBeTruthy();
    const theirs = screen.getByRole("button", { name: "Review Theirs, Waiting for your approval" });
    expect(within(theirs.parentElement!).getAllByRole("button")).toEqual([theirs]);
  });
});

function step(overrides: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "s1",
    nodeId: "n1",
    nodeType: "checkpoint",
    agentId: null,
    agentName: null,
    status: "waiting",
    inputData: null,
    outputData: null,
    model: null,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    startedAt: null,
    completedAt: null,
    durationMs: null,
    ...overrides,
  };
}

function preview(overrides: Partial<RunPreview> = {}): RunPreview {
  return {
    runId: "r1",
    workflowId: "w1",
    workflowName: "Invoice sync",
    runNumber: 4,
    status: "waiting",
    triggerType: "manual",
    createdByName: null,
    startedAt: NOW - HOUR,
    createdAt: NOW - HOUR,
    graph: null,
    focusStep: step(),
    focusLabel: "Approve reply",
    error: null,
    rerunCandidates: [],
    payloadsVisible: true,
    reviewFiles: [],
    ...overrides,
  };
}

describe("HomeReviewPanel attention section", () => {
  const panel = (row: AttentionRow, runPreview: RunPreview | null) => {
    const props: HomeReviewPanelProps = {
      row,
      preview: runPreview,
      previewUnavailable: false,
      focusActions: false,
      now: NOW,
      viewerId: "me",
      position: { index: 1, total: 1 },
      nextTitle: null,
      onPrev: () => {},
      onNext: () => {},
      onClose: () => {},
      onResolved: () => {},
    };
    return renderAt(<HomeReviewPanel {...props} />);
  };

  it("marks an approval with a Your turn pill and the step as heading, with no tint or inner card", () => {
    panel(WAITING_ROW, preview({ focusStep: step({ inputData: "Hi Dana" }) }));
    const section = screen.getByRole("region", { name: "Approve reply" });
    expect(section.style.background).toBe("");
    expect(within(section).getByText("Your turn")).toBeTruthy();
    // The pill sits at the heading's right end; the wait kind is read out, not shown.
    expect(within(section).getByRole("heading", { name: "Approve reply, Approval" }).nextElementSibling?.textContent).toBe("Your turn");
    expect(within(section).getByText(", Approval").className).toContain("sr-only");
    expect(section.querySelector(".rounded-\\[10px\\]")).toBeNull();
    expect(within(section).getByLabelText("Input under review")).toBeTruthy();
    expect(within(section).getByLabelText("Decision comment")).toBeTruthy();
  });

  it("names the wait while the step's name is still loading", () => {
    panel(WAITING_ROW, null);
    expect(screen.getByRole("region", { name: "Waiting for your approval" })).toBeTruthy();
  });

  it("shows a failure's error under a red-dot Your turn pill", () => {
    panel(
      { ...WAITING_ROW, kind: "failed", waitingStep: undefined },
      preview({ focusLabel: "Send email", error: "SMTP refused the message" }),
    );
    const section = screen.getByRole("region", { name: "Send email" });
    expect(within(section).getByText("Your turn").querySelector("span")?.style.background).toBe("var(--accent-red)");
    expect(within(section).getByText(", Failed")).toBeTruthy();
    expect(within(section).getByText("SMTP refused the message")).toBeTruthy();
  });

  it("shows the starter of an email approval the email and a Review link, not a note that the run is someone else's", () => {
    const inputData = serializeReviewPayload({
      format: "email",
      status: "ready",
      to: ["Ada <ada@example.com>"],
      cc: [],
      subject: "Shipping notice",
      body: "Thanks.",
      attachments: [],
      notes: [],
    });
    panel(
      { ...WAITING_ROW, waitingStep: { id: "s1", nodeType: "checkpoint", reviewFormat: "email" } },
      preview({ focusStep: step({ nodeType: "checkpoint", inputData }) }),
    );
    expect(screen.getByText("Shipping notice")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Review Invoice sync" })).toBeTruthy();
    expect(screen.queryByText(/Only the person who started this run/)).toBeNull();
    // Read-only here: the run page is where it is edited and approved.
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Subject" })).toBeNull();
  });

  it("offers this computer, the Data Room and a save target for a file wait, as the run page does", () => {
    const { unmount } = panel(
      { ...WAITING_ROW, waitingStep: { id: "s1", nodeType: "file_upload" } },
      preview({ focusLabel: "Add the invoice", focusStep: step({ nodeType: "file_upload" }) }),
    );
    const upload = screen.getByRole("region", { name: "Add the invoice" });
    expect(within(upload).getByRole("button", { name: "Choose file" })).toBeTruthy();
    expect(within(upload).getByRole("button", { name: "From Data Room" })).toBeTruthy();
    // The section decides it, so the footer's local-only Upload is gone.
    expect(screen.queryByRole("button", { name: "Upload file" })).toBeNull();
    unmount();

    panel(
      { ...WAITING_ROW, waitingStep: { id: "s1", nodeType: "file_download" } },
      preview({
        focusLabel: "Save the note",
        focusStep: step({ nodeType: "file_download", outputData: JSON.stringify({ file_id: "f1", filename: "note.pdf" }) }),
      }),
    );
    const save = screen.getByRole("region", { name: "Save the note" });
    expect(within(save).getByRole("button", { name: "Download" })).toBeTruthy();
    expect(within(save).getByRole("button", { name: "Save to Data Room" })).toBeTruthy();
    expect(screen.queryByText(/Only the person who started this run/)).toBeNull();
  });

  it("keeps a file wait read-only for a viewer who did not start the run", () => {
    panel(
      { ...WAITING_ROW, createdBy: "someone-else", waitingStep: { id: "s1", nodeType: "file_upload" } },
      preview({ focusLabel: "Add the invoice", focusStep: step({ nodeType: "file_upload" }) }),
    );
    expect(screen.queryByRole("button", { name: "Choose file" })).toBeNull();
    expect(screen.getByText(/Only the person who started this run/)).toBeTruthy();
  });

  it("renders an agent's inputs form bare inside the section, keeping its fields and Continue", () => {
    panel(
      { ...WAITING_ROW, waitingStep: { id: "s1", nodeType: "agent" } },
      preview({
        focusLabel: "Clause checker",
        focusStep: step({ nodeType: "agent", outputData: JSON.stringify({ inputs_required: { variables: ["region"] } }) }),
      }),
    );
    const section = screen.getByRole("region", { name: "Clause checker" });
    expect(within(section).getByText(", Inputs")).toBeTruthy();
    // No second frame or title from the run page's card.
    expect(within(section).queryByRole("region")).toBeNull();
    expect(within(section).queryByText("Fill in before this step runs")).toBeNull();
    expect(within(section).getByText("region")).toBeTruthy();
    expect(within(section).getByRole("button", { name: "Continue" })).toBeTruthy();
  });
});

describe("HomeActivity", () => {
  it("shows the empty state for a quiet window", () => {
    renderAt(<HomeActivity workflows={NO_WORKFLOWS} data={consoleData()} now={NOW} tzOffsetMinutes={null} />);
    expect(screen.getByText("No runs in the last 6h")).toBeTruthy();
    expect(screen.getByText("Workflow runs show up here as they start.")).toBeTruthy();
  });

  it("shows the unavailable state when the series failed to load", () => {
    renderAt(<HomeActivity workflows={NO_WORKFLOWS} data={consoleData({ series: null })} now={NOW} tzOffsetMinutes={null} />);
    expect(screen.getByText("Activity is unavailable right now.")).toBeTruthy();
    expect(screen.queryByText(/No runs in the last/)).toBeNull();
  });

  it("shows the unavailable state when the runs failed to load", () => {
    renderAt(<HomeActivity workflows={NO_WORKFLOWS} data={consoleData({ runs: null })} now={NOW} tzOffsetMinutes={null} />);
    expect(screen.getByText("Activity is unavailable right now.")).toBeTruthy();
  });

  it("places each column on the lanes' time scale and keys the legend by tone", () => {
    const { container } = renderAt(
      <HomeActivity
        workflows={NO_WORKFLOWS}
        data={consoleData({
          series: { bucketMs: HOUR, items: [bucket(NOW - 3 * HOUR, { succeeded: 2, failed: 1 })] },
          runs: { items: [run("r1")], truncated: false },
        })}
        now={NOW}
        tzOffsetMinutes={null}
      />,
    );
    // 3h into a 6h window, one hour wide, minus the 2px gap.
    const column = container.querySelector<HTMLElement>("[style*='left: 50%']");
    expect(column?.style.width).toMatch(/^calc\(16\.66\d*% - 2px\)$/);
    for (const label of ["Done", "Running", "Needs you", "Failed"]) expect(screen.getByText(label)).toBeTruthy();
  });

  it("draws each lane with its workflow's own icon", () => {
    const workflows = [{ id: "w1", iconName: "Receipt" } as HomeWorkflowCard];
    renderAt(
      <HomeActivity
        workflows={workflows}
        data={consoleData({
          series: { bucketMs: HOUR, items: [bucket(NOW - 2 * HOUR, { succeeded: 1 })] },
          runs: { items: [run("r1")], truncated: false },
        })}
        now={NOW}
        tzOffsetMinutes={null}
      />,
    );
    const lane = screen.getByRole("link", { name: "Invoice sync" });
    expect(lane.querySelector("svg.lucide-receipt")).not.toBeNull();
  });

  it("marks the window it is switching to while the loader runs", async () => {
    renderAt(<HomeActivity workflows={NO_WORKFLOWS} data={consoleData()} now={NOW} tzOffsetMinutes={null} />, "/home");
    const section = screen.getByRole("region", { name: "Activity" });
    expect(section.getAttribute("aria-busy")).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("link", { name: "7d" }));
    });
    expect(section.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("link", { name: "6h" }).className).toContain("opacity-50");
  });

  it("says when the lanes show only the first page of runs", () => {
    const items = Array.from({ length: 100 }, (_, i) => run(`r${i}`));
    renderAt(
      <HomeActivity
        workflows={NO_WORKFLOWS}
        data={consoleData({
          series: {
            bucketMs: HOUR,
            items: [{ start: NOW - 2 * HOUR, total: 140, succeeded: 140, failed: 0, running: 0, waiting: 0, cancelled: 0, rejected: 0, pending: 0 }],
          },
          runs: { items, truncated: true },
        })}
        now={NOW}
        tzOffsetMinutes={null}
      />,
    );
    expect(screen.getByText("Showing the latest 100 runs")).toBeTruthy();
  });

  it("marks the active window and keeps other search params", () => {
    renderAt(<HomeActivity workflows={NO_WORKFLOWS} data={consoleData({ window: "24h" })} now={NOW} tzOffsetMinutes={null} />, "/?tab=x&window=24h");
    const active = screen.getByRole("link", { name: "24h" });
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "6h" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("link", { name: "7d" }).getAttribute("href")).toBe("/?tab=x&window=7d");
  });

  it("offers since last visit first only when there was a previous visit", () => {
    renderAt(<HomeActivity workflows={NO_WORKFLOWS} data={consoleData()} now={NOW} tzOffsetMinutes={null} />, "/");
    expect(screen.queryByRole("link", { name: "Since last visit" })).toBeNull();
    cleanup();
    renderAt(
      <HomeActivity
        workflows={NO_WORKFLOWS}
        data={consoleData({ window: "last", lastVisitMs: NOW - 3 * HOUR, fromMs: NOW - 3 * HOUR })}
        now={NOW}
        tzOffsetMinutes={null}
      />,
      "/",
    );
    const links = screen.getAllByRole("link").map((link) => link.textContent);
    expect(links.slice(0, 2)).toEqual(["Since last visit", "1h"]);
    expect(screen.getByRole("link", { name: "Since last visit" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByText("No runs since your last visit")).toBeTruthy();
  });

  it("links each bar to its run and names it", () => {
    renderAt(
      <HomeActivity
        workflows={NO_WORKFLOWS}
        data={consoleData({
          series: {
            bucketMs: HOUR,
            items: [{ start: NOW - 2 * HOUR, total: 1, succeeded: 0, failed: 1, running: 0, waiting: 0, cancelled: 0, rejected: 0, pending: 0 }],
          },
          runs: { items: [run("r9", { status: "failed", workflowName: null })], truncated: false },
        })}
        now={NOW}
        tzOffsetMinutes={null}
      />,
    );
    const bar = screen.getByRole("link", { name: /Untitled workflow, Failed/ });
    expect(bar.getAttribute("href")).toBe("/runs/r9");
    // Shown only once the bar is wide enough to hold it whole.
    const label = within(bar).getByText("Failed");
    expect(label.className).toMatch(/\bhidden\b/);
    expect(label.className).toContain("@min-[52px]:inline");
    expect(bar.className).toContain("@container");
  });

  it("layers bars by urgency and leaves unlabelled bars without padding", () => {
    renderAt(
      <HomeActivity
        workflows={NO_WORKFLOWS}
        data={consoleData({
          series: { bucketMs: HOUR, items: [bucket(NOW - 2 * HOUR, { succeeded: 1, waiting: 1 })] },
          runs: {
            items: [
              run("r1"),
              run("r2", { status: "waiting", completedAt: null }),
            ],
            truncated: false,
          },
        })}
        now={NOW}
        tzOffsetMinutes={null}
      />,
    );
    const done = screen.getByRole("link", { name: /Invoice sync, Succeeded/ });
    const waiting = screen.getByRole("link", { name: /Invoice sync, Waiting/ });
    expect(done.className).toContain("z-[1]");
    expect(waiting.className).toContain("z-[4]");
    expect(done.className).not.toMatch(/\bpx-/);
    expect(done.textContent).toBe("");
    expect(waiting.style.boxShadow).toContain("0 0 0 1px var(--bg-primary)");
  });

  it("labels weekday ticks in the viewer's language", async () => {
    // Any bundle makes zh-TW the resolved language; the copy falls back to en.
    i18n.addResourceBundle("zh-TW", "common", { "home.console.activity.heading": "活動" }, true, false);
    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
    try {
      renderAt(
        <HomeActivity
          workflows={NO_WORKFLOWS}
          data={consoleData({
            window: "7d",
            fromMs: NOW - 7 * 24 * HOUR,
            series: { bucketMs: 24 * HOUR, items: [bucket(NOW - 24 * HOUR, { succeeded: 1 })] },
            runs: { items: [run("r1")], truncated: false },
          })}
          now={NOW}
          tzOffsetMinutes={null}
        />,
      );
      expect(screen.getAllByText(/^週[一二三四五六日]$/).length).toBeGreaterThan(0);
    } finally {
      await act(async () => {
        await i18n.changeLanguage("en");
      });
      i18n.removeResourceBundle("zh-TW", "common");
    }
  });
});
