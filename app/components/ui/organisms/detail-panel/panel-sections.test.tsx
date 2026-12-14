import { fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";

import { clearPanelLayoutForTests, PanelLayoutServerContext } from "~/lib/panel-layout-store";
import { readPanelLayoutCookie } from "~/lib/panel-layout";
import { TooltipProvider } from "~/components/ui/molecules/tooltip";

import { PanelSection } from "./panel-section";
import { PanelSections } from "./panel-sections";

const ORDER = ["status", "timing", "error"] as const;

function renderPanel({ withError = true }: { withError?: boolean } = {}) {
  return render(
    <PanelSections
      panel="test-panel"
      order={ORDER}
      sections={{
        status: (
          <PanelSection label="Status">
            <p>Status body</p>
          </PanelSection>
        ),
        timing: (
          <PanelSection label="Timing">
            <p>Timing body</p>
          </PanelSection>
        ),
        error: withError ? (
          <PanelSection label="Error">
            <p>Error body</p>
          </PanelSection>
        ) : null,
      }}
    />,
  );
}

const titles = () => screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);

describe("PanelSections", () => {
  beforeEach(() => clearPanelLayoutForTests());

  it("folds a section from the chevron beside its title and remembers it", () => {
    const { unmount } = renderPanel();
    const toggle = screen.getByRole("button", { name: "Timing" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Timing body")).not.toBeVisible();
    expect(screen.getByText("Status body")).toBeVisible();

    unmount();
    renderPanel();
    expect(screen.getByRole("button", { name: "Timing" })).toHaveAttribute("aria-expanded", "false");
  });

  it("moves a section with its handle's arrow keys and keeps a hidden section's slot", () => {
    const { unmount } = renderPanel({ withError: false });
    expect(titles()).toEqual(["Status", "Timing"]);

    fireEvent.keyDown(screen.getByRole("button", { name: /^Reorder Status/ }), { key: "ArrowDown" });
    expect(titles()).toEqual(["Timing", "Status"]);
    expect(screen.getByText("Status moved to position 2 of 2")).toBeInTheDocument();

    unmount();
    renderPanel();
    expect(titles()).toEqual(["Timing", "Status", "Error"]);
  });

  it("stores an arrangement that matches the default as never arranged", () => {
    renderPanel();
    const handle = () => screen.getByRole("button", { name: /^Reorder Status/ });
    fireEvent.keyDown(handle(), { key: "ArrowDown" });
    fireEvent.keyDown(handle(), { key: "ArrowUp" });
    expect(readPanelLayoutCookie(document.cookie).panels["test-panel"].order).toEqual([]);
  });

  it("renders the arrangement the request carried on the server, before any storage is readable", () => {
    const html = renderToString(
      // The server render the app does: inside the root's one TooltipProvider.
      <TooltipProvider>
        <PanelLayoutServerContext.Provider
          value={{ panels: { "test-panel": { order: ["error", "timing", "status"], collapsed: ["timing"] } }, width: null, sidebarWidth: null, paletteWidth: null }}
        >
          <PanelSections
            panel="test-panel"
            order={ORDER}
            sections={{
              status: <PanelSection label="Status">Status body</PanelSection>,
              timing: <PanelSection label="Timing">Timing body</PanelSection>,
              error: <PanelSection label="Error">Error body</PanelSection>,
            }}
          />
        </PanelLayoutServerContext.Provider>
      </TooltipProvider>,
    );
    expect(html.indexOf("Error")).toBeLessThan(html.indexOf("Timing"));
    expect(html.indexOf("Timing")).toBeLessThan(html.indexOf("Status"));
    expect(html).toMatch(/aria-expanded="false"[^>]*>(<span[^>]*>)?Timing/);
  });

  it("keeps a field section's title as the field's label, and folds from the chevron alone", () => {
    render(
      <PanelSections
        panel="field-panel"
        order={["input", "notes"]}
        sections={{
          input: (
            <PanelSection label="Input" labelFor="input-field">
              <textarea id="input-field" />
            </PanelSection>
          ),
          notes: (
            <PanelSection label="Notes">
              <p>Notes body</p>
            </PanelSection>
          ),
        }}
      />,
    );
    const field = screen.getByRole("textbox", { name: "Input" });
    const toggle = screen.getByRole("button", { name: "Input section" });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(field).not.toBeVisible();
  });

  it("offers no handle when there is nothing to reorder against", () => {
    render(
      <PanelSections
        panel="single"
        order={["only"]}
        sections={{
          only: (
            <PanelSection label="Only">
              <p>Only body</p>
            </PanelSection>
          ),
        }}
      />,
    );
    expect(screen.queryByRole("button", { name: /^Reorder/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Only" })).toBeInTheDocument();
  });
});

describe("PanelSection outside PanelSections", () => {
  it("renders a static section with a plain heading", () => {
    render(
      <PanelSection label="Session" trailing={<span>trailing</span>}>
        <p>Session body</p>
      </PanelSection>,
    );
    expect(screen.getByRole("heading", { name: "Session" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("trailing")).toBeInTheDocument();
  });
});
