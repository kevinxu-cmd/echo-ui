import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";

import { zhI18n } from "../../../test/zh-i18n";

import { RunsFilterBar } from "./runs-filter-bar";
import { DEFAULT_RUNS_QUERY, type RunsQueryState } from "./runs-url-state";

const WORKFLOWS = [
  { id: "w1", name: "Price & Stock Watch" },
  { id: "w2", name: "Support escalation" },
];

function setup(state: Partial<RunsQueryState> = {}) {
  const onChange = vi.fn();
  render(
    <RunsFilterBar
      state={{ ...DEFAULT_RUNS_QUERY, ...state }}
      workflows={WORKFLOWS}
      total={94}
      onChange={onChange}
    />,
  );
  return { onChange };
}

const clearButton = () => screen.queryByRole("button", { name: "Clear search" });
const searchBox = () => screen.getByRole("searchbox", { name: "Filter workflows" });

describe("RunsFilterBar in zh-TW", () => {
  it("names the grain and the date range in the viewer's language", async () => {
    render(
      <I18nextProvider i18n={await zhI18n()}>
        <RunsFilterBar
          state={{ ...DEFAULT_RUNS_QUERY, grain: "workflow", range: "30d" }}
          workflows={WORKFLOWS}
          total={94}
          onChange={vi.fn()}
        />
      </I18nextProvider>,
    );
    expect(screen.getByRole("button", { name: "分組列" })).toHaveTextContent("依工作流程");
    expect(screen.getByRole("button", { name: "依日期範圍篩選" })).toHaveTextContent("過去 30 天");
  });
});

describe("RunsFilterBar search field", () => {
  it("commits the query once the typing settles, not on every keystroke", async () => {
    const user = userEvent.setup();
    const { onChange } = setup();

    await user.type(searchBox(), "esc");

    expect(onChange).not.toHaveBeenCalled();
    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ q: "esc" }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("empties only the text and commits at once, without waiting out the debounce", async () => {
    const user = userEvent.setup();
    const { onChange } = setup({ q: "escalation", statuses: ["failed"], workflowIds: ["w2"] });

    await user.click(clearButton() as HTMLElement);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ q: "" });
    expect(searchBox()).toHaveValue("");
  });
});

describe("RunsFilterBar multi-select filters", () => {
  it("adds a status to the ones already picked, and keeps the menu open", async () => {
    const user = userEvent.setup();
    const { onChange } = setup({ grain: "run", statuses: ["failed"] });

    await user.click(screen.getByRole("button", { name: "Filter by status" }));
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Rejected" }));

    expect(onChange).toHaveBeenCalledWith({ statuses: ["failed", "rejected"] });
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("unticks a picked status", async () => {
    const user = userEvent.setup();
    const { onChange } = setup({ grain: "run", statuses: ["failed", "rejected"] });

    await user.click(screen.getByRole("button", { name: "Filter by status" }));
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Failed" }));

    expect(onChange).toHaveBeenCalledWith({ statuses: ["rejected"] });
  });

  it("clears the filter from its own 'any' row, which reads as ticked when nothing is", async () => {
    const user = userEvent.setup();
    const { onChange } = setup({ grain: "run", triggers: ["cron", "webhook"] });

    await user.click(screen.getByRole("button", { name: "Filter by trigger" }));
    const any = await screen.findByRole("menuitemcheckbox", { name: "Any trigger" });
    expect(any).toHaveAttribute("aria-checked", "false");
    await user.click(any);

    expect(onChange).toHaveBeenCalledWith({ triggers: [] });
  });

  it("reads back the first pick in menu order, then how many more", () => {
    setup({ grain: "run", statuses: ["rejected", "failed"], workflowIds: ["w2", "w1"] });

    expect(screen.getByRole("button", { name: "Filter by status" })).toHaveTextContent("Failed+1");
    expect(screen.getByRole("button", { name: "Filter by workflow" })).toHaveTextContent(
      "Price & Stock Watch+1",
    );
  });

  it("never reads 'All workflows' over a table narrowed by a workflow it cannot name", () => {
    setup({ grain: "run", workflowIds: ["gone"] });

    expect(visibleValue(screen.getByRole("button", { name: "Filter by workflow" }))).toBe("1 workflow");
  });
});

function visibleValue(trigger: HTMLElement) {
  return [...trigger.querySelectorAll("span")]
    .filter((el) => el.children.length === 0 && !el.classList.contains("invisible"))
    .map((el) => el.textContent)
    .join("");
}

describe("RunsFilterBar grain chip", () => {

  it("switches the grain without disturbing any filter", async () => {
    const user = userEvent.setup();
    const { onChange } = setup({ grain: "workflow", statuses: ["failed"] });

    await user.click(screen.getByRole("button", { name: "Group rows" }));
    await user.click(screen.getByRole("menuitemradio", { name: "By run" }));

    expect(onChange).toHaveBeenCalledWith({ grain: "run" });
  });
});
