// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub, useLocation } from "react-router";
import { describe, expect, it } from "vitest";

import { UseInButton } from "./use-in-button";

function UrlProbe() {
  const location = useLocation();
  return <span data-testid="url">{`${location.pathname}${location.search}${location.hash}`}</span>;
}

function renderButton(props: React.ComponentProps<typeof UseInButton>) {
  const Stub = createRoutesStub([
    {
      path: "/library",
      Component: () => (
        <div className="group/card">
          <UseInButton {...props} />
          <UrlProbe />
        </div>
      ),
    },
    { path: "/chat", Component: UrlProbe },
    { path: "/runs", Component: UrlProbe },
  ]);
  return render(<Stub initialEntries={["/library"]} />);
}

describe("UseInButton", () => {
  it.each([
    ["agent", "a1", "Chat with Support Triage", "/chat?source=agent%3Aa1"],
    ["workflow", "w1", "Run Support Triage", "/runs?grain=run&workflow=w1"],
  ] as const)("sends a %s to its destination", async (kind, id, name, url) => {
    const user = userEvent.setup();
    renderButton({ kind, id, name: "Support Triage" });
    await user.click(screen.getByRole("button", { name }));
    expect(screen.getByTestId("url")).toHaveTextContent(url);
  });

  it.each([
    ["agent", "This agent is not ready yet"],
    ["workflow", "This workflow has no active version"],
  ] as const)("disables a %s with a reason", async (kind, reason) => {
    const user = userEvent.setup();
    renderButton({ kind, id: "x", name: "Support Triage", disabled: true });
    const button = screen.getByRole("button", { name: /Support Triage/ });
    expect(button).toBeDisabled();
    await user.hover(button);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(reason);
  });
});
