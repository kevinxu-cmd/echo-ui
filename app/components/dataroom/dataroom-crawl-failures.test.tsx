import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CrawlFailuresDialog } from "./dataroom-crawl-failures";
import { CrawlLimitDialog } from "./dataroom-crawl-limit-dialog";

const FAILED = [
  { url: "https://a.example/one", error: "403 Forbidden" },
  { url: "https://a.example/two", error: "Timed out" },
];

function renderFailures() {
  const onClose = vi.fn();
  const onRetry = vi.fn();
  render(<CrawlFailuresDialog failedUrls={FAILED} onClose={onClose} onRetry={onRetry} />);
  return { onClose, onRetry };
}

describe("CrawlFailuresDialog", () => {
  it("opens with every failed page selected and retries the ones still ticked", async () => {
    const user = userEvent.setup();
    const { onClose, onRetry } = renderFailures();

    expect(await screen.findByRole("checkbox", { name: "Select all" })).toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: "https://a.example/one" }));
    expect(screen.getByRole("checkbox", { name: "Select all" })).not.toBeChecked();

    await user.click(screen.getByRole("button", { name: "Retry (1)" }));
    expect(onRetry).toHaveBeenCalledWith(["https://a.example/two"]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("toggles a page from its label text, not only from the box", async () => {
    const user = userEvent.setup();
    renderFailures();

    await user.click(await screen.findByText("Timed out"));
    expect(screen.getByRole("checkbox", { name: "https://a.example/two" })).not.toBeChecked();
  });

  it("cannot retry once nothing is selected", async () => {
    const user = userEvent.setup();
    const { onRetry } = renderFailures();

    await user.click(await screen.findByRole("checkbox", { name: "Select all" }));
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry).toBeDisabled();
    await user.click(retry);
    expect(onRetry).not.toHaveBeenCalled();
  });
});

describe("CrawlLimitDialog", () => {
  it("closes on Got it", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<CrawlLimitDialog onClose={onClose} />);

    await user.click(await screen.findByRole("button", { name: "Got it" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
