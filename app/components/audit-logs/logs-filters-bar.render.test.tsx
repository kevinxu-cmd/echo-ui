import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRoutesStub, useLocation } from "react-router";
import { describe, expect, it } from "vitest";

import { LogsFiltersBar } from "./logs-filters-bar";
import { logsTabPath, type LogsTab } from "~/utils/audit-logs-tabs";

/** Lets the navigation and the open popover's positioning finish, inside act. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function renderBar(tab: LogsTab, initialSearch: string, pathname = logsTabPath(tab)) {
  function Probe() {
    const { pathname: at, search } = useLocation();
    return <output data-testid="url">{`${at}${search}`}</output>;
  }

  const Stub = createRoutesStub([
    {
      path: pathname,
      Component: () => (
        <>
          <LogsFiltersBar
            tab={tab}
            pathname={pathname}
            agentOptions={[]}
            initialQ=""
            initialAgentId=""
            initialState=""
            initialStatus=""
            initialDateFrom=""
            initialDateTo=""
            currentSort={null}
            currentRunSort={null}
            onClearFilters={() => {}}
            now={Date.UTC(2026, 8, 1, 12)}
            timeZone="UTC"
          />
          <Probe />
        </>
      ),
    },
  ]);
  render(<Stub initialEntries={[`${pathname}${initialSearch}`]} />);
  return () => screen.getByTestId("url").textContent ?? "";
}

describe("LogsFiltersBar keeps you on the list you are reading", () => {
  it.each([
    ["chats", "/audit-logs/chats"],
    ["workflows", "/audit-logs/workflows"],
    ["workflows", "/audit-logs/workflows/wf-1"],
  ] as const)("applies a %s search without leaving %s", async (tab, pathname) => {
    const url = renderBar(tab, "", pathname);

    const input = screen.getByRole("searchbox");
    fireEvent.change(input, { target: { value: "refund" } });
    fireEvent.submit(input.closest("form")!);

    await settle();
    expect(url()).toBe(`${pathname}?q=refund`);
  });
});

describe("LogsFiltersBar stages what is picked until Apply", () => {
  function openFilters(tab: LogsTab) {
    const url = renderBar(tab, "");
    fireEvent.click(screen.getByRole("button", { name: /Filters/ }));
    return url;
  }

  it("does not navigate when a filter is picked", async () => {
    const url = openFilters("chats");

    fireEvent.change(screen.getByLabelText("Date from"), { target: { value: "2026-09-13" } });
    await settle();

    expect(url()).not.toContain("date_from");
  });

  it("applies every staged filter at once", async () => {
    const url = openFilters("chats");

    fireEvent.change(screen.getByLabelText("Date from"), { target: { value: "2026-09-13" } });
    fireEvent.change(screen.getByLabelText("Date to"), { target: { value: "2026-09-16" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await settle();

    expect(url()).toContain("date_from=2026-09-13");
    expect(url()).toContain("date_to=2026-09-16");
  });

  it("applies on Enter while the popover is open", async () => {
    const url = openFilters("chats");

    const from = screen.getByLabelText("Date from");
    fireEvent.change(from, { target: { value: "2026-09-13" } });
    fireEvent.keyDown(from, { key: "Enter" });
    await settle();

    expect(url()).toContain("date_from=2026-09-13");
  });
});
