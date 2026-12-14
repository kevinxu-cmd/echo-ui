import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deriveOnboarding } from "./home-core";
import { HomeSetupSpotlight } from "./home-setup-spotlight";

// jsdom lays nothing out, so anchors have no client rects: stand in for the
// geometry and let the prompt's own logic run.
vi.mock("~/components/ui/organisms/spotlight", () => ({
  findTourAnchor: () => document.body,
  useSpotlightRect: (el: HTMLElement | null) =>
    el ? { rect: new DOMRect(0, 0, 200, 120), radius: "10px" } : null,
  SpotlightDim: () => null,
}));

function renderAt(chatCount: number) {
  const { steps } = deriveOnboarding({ agentCount: 0, documentCount: 0, chatCount, workflowCount: 0 });
  return render(
    <MemoryRouter initialEntries={["/home"]}>
      <Routes>
        <Route path="/home" element={<HomeSetupSpotlight steps={steps} firstReadyAgentId={null} />} />
        <Route path="/chat" element={<p>chat page</p>} />
        <Route path="/dataroom" element={<p>dataroom page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function advance(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

describe("HomeSetupSpotlight", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("waits on Home until the user chooses Chat", async () => {
    renderAt(0);
    await advance(600);
    expect(screen.getByText("Start with a question")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /skip/i })).toBeNull();
    await advance(30_000);
    expect(screen.queryByText("chat page")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Start in Chat" }));
    expect(screen.getByText("chat page")).toBeInTheDocument();
  });

  it("moves on to the Dataroom once a chat exists", async () => {
    renderAt(1);
    await advance(600);
    fireEvent.click(screen.getByRole("button", { name: "Open the Dataroom" }));
    expect(screen.getByText("dataroom page")).toBeInTheDocument();
  });

  it("stands down for this visit on Not yet, without navigating", async () => {
    renderAt(0);
    await advance(600);
    fireEvent.click(screen.getByRole("button", { name: "Not yet" }));
    await advance(1000);
    expect(screen.queryByText("Start with a question")).toBeNull();
    expect(screen.queryByText("chat page")).toBeNull();
  });
});
