/**
 * State-matrix coverage for the Run-mode header cluster. Every assertion goes
 * through the rendered output (roles, accessible names, disabled/title
 * attributes) rather than component internals, because the whole point of
 * RunActions is that two different hosts render it and see the same surface.
 *
 * Radix menus only mount their items once open, so each menu assertion clicks
 * the trigger with userEvent first (same idiom as run-tabs-strip.test.tsx).
 * Selecting an item closes the menu, so mode-per-mode Retry assertions live in
 * their own tests instead of chaining off one open.
 */

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { WorkflowRunStatus } from "~/lib/workflows.mappers";
import { RunActions, type RunActionsProps, type RunActionsTarget } from "./run-actions";

const OWNER_ONLY_STOP = "Only the person who started this run can stop it.";
const OWNER_ONLY_RETRY = "Only the person who started this run can re-run it.";

function target(overrides: Partial<RunActionsTarget> = {}): RunActionsTarget {
  return { runId: "run-1", status: "running", canMutate: true, detailLoaded: true, ...overrides };
}

function renderActions(overrides: Partial<RunActionsProps> = {}) {
  const props: RunActionsProps = {
    target: null,
    busy: false,
    onStop: vi.fn(),
    onRetry: vi.fn(),
    onStartRun: vi.fn(),
    startDisabled: false,
    startDisabledReason: null,
    onCopyLink: vi.fn(),
    onReconnect: vi.fn(),
    onDownload: vi.fn(),
    ...overrides,
  };
  const view = render(<RunActions {...props} />);
  return { ...view, props };
}

async function openOverflow(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Run options" }));
  return await screen.findByRole("menu");
}

function primaryRun() {
  return screen.getByRole("button", { name: "Run" });
}

function queryRetry() {
  return screen.queryByRole("button", { name: "Retry" });
}

const LIVE_STATUSES: WorkflowRunStatus[] = ["pending", "running", "waiting"];
const DONE_STATUSES: WorkflowRunStatus[] = ["succeeded", "cancelled"];

describe("RunActions - no run tab open", () => {
  it("renders an enabled Run primary and no Retry", () => {
    renderActions();
    expect(primaryRun()).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Stop" })).not.toBeInTheDocument();
    expect(queryRetry()).not.toBeInTheDocument();
  });

  it("starts a run from the primary", async () => {
    const user = userEvent.setup();
    const { props } = renderActions();
    await user.click(primaryRun());
    expect(props.onStartRun).toHaveBeenCalledOnce();
  });

  it("disables Run with the host's reason when the host says so", async () => {
    const user = userEvent.setup();
    renderActions({ startDisabled: true, startDisabledReason: "Save the workflow first." });
    expect(primaryRun()).toBeDisabled();
    await user.hover(primaryRun());
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Save the workflow first.");
  });

  it("disables every overflow item because there is nothing to act on", async () => {
    const user = userEvent.setup();
    renderActions();
    const menu = await openOverflow(user);
    const items = within(menu).getAllByRole("menuitem");
    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(item).toHaveAttribute("aria-disabled", "true");
    }
  });
});

describe("RunActions - live run", () => {
  it.each(LIVE_STATUSES)("shows Stop instead of Run while %s", (status) => {
    renderActions({ target: target({ status }) });
    expect(screen.getByRole("button", { name: "Stop" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Run" })).not.toBeInTheDocument();
    expect(queryRetry()).not.toBeInTheDocument();
  });

  it("stops the run by id", async () => {
    const user = userEvent.setup();
    const { props } = renderActions({ target: target({ runId: "run-77" }) });
    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(props.onStop).toHaveBeenCalledWith("run-77");
    expect(props.onStartRun).not.toHaveBeenCalled();
  });

  it("disables Stop while another mutation is in flight", () => {
    renderActions({ target: target(), busy: true });
    expect(screen.getByRole("button", { name: "Stop" })).toBeDisabled();
  });

  it("disables Stop with an explanatory tooltip when the viewer did not start the run", async () => {
    const user = userEvent.setup();
    renderActions({ target: target({ canMutate: false }) });
    const stop = screen.getByRole("button", { name: "Stop" });
    expect(stop).toBeDisabled();
    await user.hover(stop);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(OWNER_ONLY_STOP);
  });

  it("keeps the read-only overflow items enabled when the viewer cannot mutate", async () => {
    const user = userEvent.setup();
    renderActions({ target: target({ canMutate: false }), busy: true });
    const menu = await openOverflow(user);
    for (const item of within(menu).getAllByRole("menuitem")) {
      expect(item).not.toHaveAttribute("aria-disabled");
    }
  });
});

describe("RunActions - terminal runs", () => {
  it.each([...DONE_STATUSES, "failed" as const])("shows Run alongside Retry when %s", (status) => {
    renderActions({ target: target({ status }) });
    expect(primaryRun()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Stop" })).not.toBeInTheDocument();
    expect(queryRetry()).toBeEnabled();
  });

  it("offers only a restart for a succeeded run", async () => {
    const user = userEvent.setup();
    renderActions({ target: target({ status: "succeeded" }) });
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("menuitem", { name: "Restart from beginning" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Resume/ })).not.toBeInTheDocument();
  });

  it.each([
    ["Resume from failed step", "resume"],
    ["Restart from beginning", "full"],
  ])("retries via %s in %s mode", async (label, mode) => {
    const user = userEvent.setup();
    const { props } = renderActions({ target: target({ status: "failed", runId: "run-9" }) });
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await user.click(await screen.findByRole("menuitem", { name: label }));
    expect(props.onRetry).toHaveBeenCalledWith("run-9", mode);
  });

  it("disables Retry while another mutation is in flight", () => {
    renderActions({ target: target({ status: "failed" }), busy: true });
    expect(queryRetry()).toBeDisabled();
  });

  it("disables Retry with an explanatory tooltip when the viewer did not start the run", async () => {
    const user = userEvent.setup();
    renderActions({ target: target({ status: "failed", canMutate: false }) });
    const retry = queryRetry();
    expect(retry).toBeDisabled();
    await user.hover(retry!);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(OWNER_ONLY_RETRY);
  });

  it("still lets a non-owner start a fresh run from the primary", () => {
    renderActions({ target: target({ status: "failed", canMutate: false }) });
    expect(primaryRun()).toBeEnabled();
  });
});

describe("RunActions - overflow menu", () => {
  it.each([
    ["Copy link to this run", "onCopyLink"],
    ["Reconnect", "onReconnect"],
    ["Download run JSON", "onDownload"],
  ] as const)("%s calls %s with the run id", async (label, handler) => {
    const user = userEvent.setup();
    const { props } = renderActions({ target: target({ runId: "run-42" }) });
    const menu = await openOverflow(user);
    await user.click(within(menu).getByRole("menuitem", { name: label }));
    expect(props[handler]).toHaveBeenCalledWith("run-42");
  });

  it("disables only Download while the tab is still seeding", async () => {
    const user = userEvent.setup();
    const { props } = renderActions({ target: target({ detailLoaded: false }) });
    const menu = await openOverflow(user);
    expect(within(menu).getByRole("menuitem", { name: "Copy link to this run" })).not.toHaveAttribute(
      "aria-disabled",
    );
    expect(within(menu).getByRole("menuitem", { name: "Reconnect" })).not.toHaveAttribute(
      "aria-disabled",
    );
    const download = within(menu).getByRole("menuitem", { name: "Download run JSON" });
    expect(download).toHaveAttribute("aria-disabled", "true");
    await user.click(download);
    expect(props.onDownload).not.toHaveBeenCalled();
  });
});
