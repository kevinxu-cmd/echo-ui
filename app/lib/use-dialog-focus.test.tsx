import { useRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  getTabbableElements,
  resolveTabTrapTarget,
  useDialogFocus,
} from "./use-dialog-focus";

function buildPanel(html: string): HTMLElement {
  const panel = document.createElement("div");
  panel.innerHTML = html;
  document.body.appendChild(panel);
  return panel;
}

describe("getTabbableElements", () => {
  it("keeps tabbables in document order and skips disabled, negative-tabindex, hidden-input, and inert elements", () => {
    const panel = buildPanel(
      '<button id="ok">ok</button>' +
        '<a id="link" href="/x">B</a>' +
        '<div id="d" tabindex="0">focusable</div>' +
        "<button disabled>disabled</button>" +
        '<div tabindex="-1">skip</div>' +
        '<input type="hidden" />' +
        '<div inert><button>inert</button></div>' +
        "<a>no href</a>",
    );
    expect(getTabbableElements(panel).map((el) => el.id)).toEqual(["ok", "link", "d"]);
    panel.remove();
  });

});

describe("resolveTabTrapTarget", () => {
  const panel = document.createElement("div");
  const first = document.createElement("button");
  const middle = document.createElement("button");
  const last = document.createElement("button");
  const tabbables = [first, middle, last];

  it("lets the browser handle in-between moves", () => {
    expect(resolveTabTrapTarget(tabbables, middle, false, panel)).toBeNull();
    expect(resolveTabTrapTarget(tabbables, middle, true, panel)).toBeNull();
    expect(resolveTabTrapTarget(tabbables, first, false, panel)).toBeNull();
    expect(resolveTabTrapTarget(tabbables, last, true, panel)).toBeNull();
  });
});

function Harness({ open, empty = false }: { open: boolean; empty?: boolean }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(open, panelRef);
  return (
    <div>
      <button type="button">opener</button>
      {open ? (
        <div ref={panelRef} role="dialog" aria-modal="true" tabIndex={-1}>
          {empty ? null : (
            <>
              <button type="button">close</button>
              <button type="button">export</button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

describe("useDialogFocus", () => {
  it("moves focus to the first tabbable element on open", () => {
    const { rerender } = render(<Harness open={false} />);
    screen.getByRole("button", { name: "opener" }).focus();
    rerender(<Harness open />);
    expect(screen.getByRole("button", { name: "close" })).toHaveFocus();
  });

  it("falls back to the panel itself when nothing inside is tabbable", () => {
    const { rerender } = render(<Harness open={false} empty />);
    screen.getByRole("button", { name: "opener" }).focus();
    rerender(<Harness open empty />);
    expect(screen.getByRole("dialog")).toHaveFocus();
  });

  it("traps Tab, wrapping from the last tabbable back to the first", () => {
    const { rerender } = render(<Harness open={false} />);
    screen.getByRole("button", { name: "opener" }).focus();
    rerender(<Harness open />);
    const exportButton = screen.getByRole("button", { name: "export" });
    exportButton.focus();
    fireEvent.keyDown(exportButton, { key: "Tab" });
    expect(screen.getByRole("button", { name: "close" })).toHaveFocus();
  });

  it("traps Shift+Tab, wrapping from the first tabbable to the last", () => {
    const { rerender } = render(<Harness open={false} />);
    screen.getByRole("button", { name: "opener" }).focus();
    rerender(<Harness open />);
    const closeButton = screen.getByRole("button", { name: "close" });
    fireEvent.keyDown(closeButton, { key: "Tab", shiftKey: true });
    expect(screen.getByRole("button", { name: "export" })).toHaveFocus();
  });

  it("recaptures focus that escaped the panel on the next Tab", () => {
    const { rerender } = render(<Harness open={false} />);
    const opener = screen.getByRole("button", { name: "opener" });
    opener.focus();
    rerender(<Harness open />);
    opener.focus();
    fireEvent.keyDown(opener, { key: "Tab" });
    expect(screen.getByRole("button", { name: "close" })).toHaveFocus();
  });

  it("restores focus to the previously focused element on close", () => {
    const { rerender } = render(<Harness open={false} />);
    const opener = screen.getByRole("button", { name: "opener" });
    opener.focus();
    rerender(<Harness open />);
    expect(opener).not.toHaveFocus();
    rerender(<Harness open={false} />);
    expect(opener).toHaveFocus();
  });
});
