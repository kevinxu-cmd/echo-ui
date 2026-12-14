// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Portal } from "./portal";

function Page() {
  return (
    <main>
      <p>Page content</p>
      <Portal>
        <div role="status">Saved</div>
      </Portal>
    </main>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Portal", () => {
  it("renders its children into a host on <body>, outside the tree that rendered it", () => {
    const { container, unmount } = render(<Page />);
    const status = screen.getByRole("status");
    expect(container).not.toContainElement(status);
    expect(status.parentElement?.parentElement).toBe(document.body);

    unmount();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    // Only Testing Library's own container is left: the portal host went with the unmount.
    expect([...document.body.children]).toEqual([container]);
  });

  it("server-renders nothing and hydrates without a mismatch, then mounts the portal", async () => {
    const html = renderToString(<Page />);
    expect(html).not.toContain("Saved");

    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const onRecoverableError = vi.fn();

    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, <Page />, { onRecoverableError });
    });

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    expect(screen.getByText("Page content")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
    expect(container).not.toContainElement(screen.getByRole("status"));

    act(() => root.unmount());
    container.remove();
  });
});
