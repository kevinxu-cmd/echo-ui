import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadTourSeen } from "~/lib/tours";

import { Tour, type TourActions, type TourSignals } from "./tour";

// jsdom lays nothing out: every anchor is "present", with a stand-in rect.
vi.mock("~/components/ui/organisms/spotlight", () => ({
  findTourAnchor: () => document.body,
  useSpotlightRect: (el: HTMLElement | null) =>
    el ? { rect: new DOMRect(0, 0, 200, 120), radius: "10px" } : null,
  SpotlightDim: () => null,
}));

const USER = "user-1";

function renderTour(actions: TourActions) {
  const view = render(<Tour id="dataroom" userId={USER} actions={actions} />);
  return {
    ...view,
    rerenderWith: (next: TourActions) =>
      view.rerender(<Tour id="dataroom" userId={USER} actions={next} />),
  };
}

async function start() {
  await act(async () => {
    vi.advanceTimersByTime(600);
  });
}

describe("Tour action steps", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it("holds on the upload step until a file is uploaded, then moves on", async () => {
    const run = vi.fn();
    const { rerenderWith } = renderTour({ "upload-file": { run, done: false } });
    await start();

    expect(screen.getByText("Upload your first file")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    // Not remembered yet: leaving now brings the tour back next visit.
    expect(loadTourSeen("dataroom", USER)).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Upload a file" }));
    expect(run).toHaveBeenCalledTimes(1);

    await act(async () => rerenderWith({ "upload-file": { run, done: true } }));
    expect(screen.getByText("Search everything")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Skip tour" })).toBeInTheDocument();
    expect(loadTourSeen("dataroom", USER)).toBe(true);
  });

  it("lets the user skip the upload step, and does not ask again", async () => {
    const run = vi.fn();
    renderTour({ "upload-file": { run, done: false } });
    await start();

    fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));
    expect(screen.queryByText("Upload your first file")).toBeNull();
    expect(run).not.toHaveBeenCalled();
    expect(loadTourSeen("dataroom", USER)).toBe(true);
  });

  it("closes the upload step on Escape, and does not ask again", async () => {
    renderTour({ "upload-file": { run: vi.fn(), done: false } });
    await start();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(screen.queryByText("Upload your first file")).toBeNull();
    expect(loadTourSeen("dataroom", USER)).toBe(true);
  });

  it("reads as a plain step for a user who has already uploaded", async () => {
    renderTour({ "upload-file": { run: vi.fn(), done: true } });
    await start();

    expect(screen.getByText("Upload your first file")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Upload a file" })).toBeNull();
    expect(loadTourSeen("dataroom", USER)).toBe(true);
  });
});

describe("Tour steps the user completes by doing them", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  const settle = (ms = 400) => act(async () => vi.advanceTimersByTime(ms));

  function renderChat(signals: TourSignals) {
    const page = (next: TourSignals) => (
      <>
        <form onSubmit={(event) => event.preventDefault()}>
          <button type="submit">Send</button>
        </form>
        <button type="button" disabled>
          Disabled
        </button>
        <a href="#dataroom">Dataroom</a>
        <Tour id="chat" userId={USER} signals={next} />
      </>
    );
    const view = render(page(signals));
    return { rerenderWith: (next: TourSignals) => view.rerender(page(next)) };
  }

  it("moves on when the user does each step, as Next would", async () => {
    const { rerenderWith } = renderChat({ "chat-agent": 0, "chat-scope": "all" });
    await start();
    expect(screen.getByText("Pick who answers")).toBeInTheDocument();

    // Picking an agent, reported by the page.
    await act(async () => rerenderWith({ "chat-agent": 1, "chat-scope": "all" }));
    await settle(399);
    expect(screen.getByText("Pick who answers")).toBeInTheDocument();
    await settle(1);
    expect(screen.getByText("Answers come from your Dataroom")).toBeInTheDocument();

    // A value still changing re-arms the wait, so it moves on once it settles.
    await act(async () => rerenderWith({ "chat-agent": 1, "chat-scope": "folder-1" }));
    await settle(300);
    await act(async () => rerenderWith({ "chat-agent": 1, "chat-scope": "folder-2" }));
    await settle(300);
    expect(screen.getByText("Answers come from your Dataroom")).toBeInTheDocument();
    await settle(100);
    expect(screen.getByText("Ask anything")).toBeInTheDocument();

    // Sending the message is the composer step done.
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await settle();
    expect(screen.getByText("Add your own files")).toBeInTheDocument();

    // A disabled control is not the step done; the link it points at is.
    fireEvent.click(screen.getByRole("button", { name: "Disabled" }));
    await settle();
    expect(screen.getByText("Add your own files")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Dataroom" }));
    await settle();
    expect(screen.queryByText("Add your own files")).toBeNull();
  });

  it("waits for Next on a signal step the page does not report", async () => {
    renderChat({});
    await start();
    await settle(2000);
    expect(screen.getByText("Pick who answers")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Answers come from your Dataroom")).toBeInTheDocument();
  });

  it("does not move on from a step that only explains", async () => {
    render(
      <>
        <button type="button">Open agent</button>
        <Tour id="agent-library-tool" userId={USER} />
      </>,
    );
    await start();
    expect(screen.getByText("Tool agents you can use")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open agent" }));
    await settle();
    expect(screen.getByText("Tool agents you can use")).toBeInTheDocument();
  });
});
