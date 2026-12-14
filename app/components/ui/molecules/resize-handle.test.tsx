// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { ResizeHandle } from "./resize-handle";

/** A panel that owns its width the way the drawer and the sidebar do: a live preview over a kept width. */
function Panel({ collapsible = false, onEnd }: { collapsible?: boolean; onEnd: (width: number | null) => void }) {
  const [kept, setKept] = useState(300);
  const [preview, setPreview] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const width = preview ?? kept;
  return (
    <div data-testid="panel" data-collapsed={collapsed} style={{ position: "relative", width: collapsed ? 48 : width }}>
      <ResizeHandle
        edge="right"
        width={width}
        min={200}
        max={400}
        label="Resize panel"
        onResize={setPreview}
        onResizeEnd={(next) => {
          onEnd(next);
          if (next != null) setKept(next);
          setPreview(null);
        }}
        collapse={collapsible ? { collapsed, width: 48, onChange: setCollapsed } : undefined}
      />
    </div>
  );
}

const handle = () => screen.getByRole("separator", { name: "Resize panel" });
const panel = () => screen.getByTestId("panel");

describe("ResizeHandle", () => {
  it("drags the panel wider, caps it at max, and keeps the width on release", async () => {
    const user = userEvent.setup();
    const onEnd = vi.fn();
    render(<Panel onEnd={onEnd} />);

    await user.pointer([
      { keys: "[MouseLeft>]", target: handle(), coords: { clientX: 300 } },
      { target: handle(), coords: { clientX: 360 } },
    ]);
    expect(panel()).toHaveStyle({ width: "360px" });
    expect(document.body.style.cursor).toBe("col-resize");

    await user.pointer([{ target: handle(), coords: { clientX: 900 } }, { keys: "[/MouseLeft]", target: handle() }]);
    expect(onEnd).toHaveBeenLastCalledWith(400);
    expect(panel()).toHaveStyle({ width: "400px" });
    expect(handle()).toHaveAttribute("aria-valuenow", "400");
    expect(document.body.style.cursor).toBe("");
  });

  it("collapses as a drag crosses min, expands on the way back, and keeps the width it ends on", async () => {
    const user = userEvent.setup();
    const onEnd = vi.fn();
    render(<Panel collapsible onEnd={onEnd} />);

    await user.pointer([
      { keys: "[MouseLeft>]", target: handle(), coords: { clientX: 300 } },
      { target: handle(), coords: { clientX: 150 } },
    ]);
    expect(panel()).toHaveAttribute("data-collapsed", "true");
    expect(handle()).toHaveAttribute("aria-valuenow", "48");

    await user.pointer([{ target: handle(), coords: { clientX: 260 } }, { keys: "[/MouseLeft]", target: handle() }]);
    expect(panel()).toHaveAttribute("data-collapsed", "false");
    expect(onEnd).toHaveBeenLastCalledWith(260);
    expect(panel()).toHaveStyle({ width: "260px" });
  });

  it("keeps nothing when a drag is released collapsed", async () => {
    const user = userEvent.setup();
    const onEnd = vi.fn();
    render(<Panel collapsible onEnd={onEnd} />);

    await user.pointer([
      { keys: "[MouseLeft>]", target: handle(), coords: { clientX: 300 } },
      { target: handle(), coords: { clientX: 100 } },
      { keys: "[/MouseLeft]", target: handle() },
    ]);
    expect(onEnd).toHaveBeenLastCalledWith(null);
    expect(panel()).toHaveAttribute("data-collapsed", "true");
  });

  it("drops the preview when the pointer is cancelled", async () => {
    const user = userEvent.setup();
    const onEnd = vi.fn();
    render(<Panel onEnd={onEnd} />);

    await user.pointer([
      { keys: "[MouseLeft>]", target: handle(), coords: { clientX: 300 } },
      { target: handle(), coords: { clientX: 380 } },
    ]);
    expect(panel()).toHaveStyle({ width: "380px" });
    fireEvent.pointerCancel(handle(), { pointerId: 1, clientX: 380 });
    expect(onEnd).toHaveBeenLastCalledWith(null);
    expect(panel()).toHaveStyle({ width: "300px" });
    expect(document.body.style.cursor).toBe("");
  });

  it("ends the drag when pointer capture is lost without a pointerup", async () => {
    const user = userEvent.setup();
    const onEnd = vi.fn();
    render(<Panel onEnd={onEnd} />);

    await user.pointer([
      { keys: "[MouseLeft>]", target: handle(), coords: { clientX: 300 } },
      { target: handle(), coords: { clientX: 340 } },
    ]);
    fireEvent.lostPointerCapture(handle(), { pointerId: 1 });
    expect(onEnd).toHaveBeenCalledOnce();
    expect(onEnd).toHaveBeenLastCalledWith(null);
    expect(document.body.style.cursor).toBe("");
    expect(document.body.style.userSelect).toBe("");

    // The drag is over: a later move no longer resizes.
    await user.pointer({ target: handle(), coords: { clientX: 390 } });
    expect(panel()).toHaveStyle({ width: "300px" });
  });

  it("steps with the arrow keys and across the collapse line", async () => {
    const user = userEvent.setup();
    const onEnd = vi.fn();
    render(<Panel collapsible onEnd={onEnd} />);

    handle().focus();
    await user.keyboard("{ArrowRight}");
    expect(onEnd).toHaveBeenLastCalledWith(316);
    for (let i = 0; i < 8; i += 1) await user.keyboard("{ArrowLeft}");
    expect(panel()).toHaveAttribute("data-collapsed", "true");
    await user.keyboard("{ArrowRight}");
    expect(panel()).toHaveAttribute("data-collapsed", "false");
  });
});
