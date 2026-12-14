// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Modal, ModalBody, ModalContent, ModalHeader, ModalTitle } from "./modal";
import { Toaster, toast } from "./toaster";
import { getToastsSnapshot, resetToasts } from "~/lib/toast-store";

beforeEach(() => {
  resetToasts();
});

afterEach(() => {
  vi.useRealTimers();
  act(() => {
    resetToasts();
  });
});

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

describe("Toaster", () => {
  it("auto-dismisses after its duration", async () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => {
      toast("Draft saved", { duration: 1000 });
    });
    expect(screen.getByText("Draft saved")).toBeInTheDocument();
    advance(1000);
    expect(screen.getByRole("listitem")).toHaveAttribute("data-removed", "true");
    advance(300);
    expect(screen.queryByText("Draft saved")).not.toBeInTheDocument();
  });

  it("never auto-dismisses a sticky toast", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => {
      toast.error("Waiting for approval", { duration: null });
    });
    advance(60_000);
    expect(screen.getByText("Waiting for approval")).toBeInTheDocument();
  });

  it("pauses the dismiss timer while the tab is hidden", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => {
      toast("Workflow run finished", { duration: 1000 });
    });

    setHidden(true);
    advance(5000);
    expect(screen.getByText("Workflow run finished")).toBeInTheDocument();

    setHidden(false);
    advance(1000);
    expect(screen.getByRole("listitem")).toHaveAttribute("data-removed", "true");
    setHidden(false);
  });

  it("banks elapsed time rather than restarting the clock on resume", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => {
      toast("Draft saved", { duration: 1000 });
    });

    advance(600);
    setHidden(true);
    advance(5000);
    setHidden(false);
    advance(400);
    expect(screen.getByRole("listitem")).toHaveAttribute("data-removed", "true");
  });

  it("gives the reader a full duration again when the toast changes what it says", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => {
      toast("Step 1 of 7", { id: "run:1", duration: 1000 });
    });
    advance(800);
    act(() => {
      toast("Step 2 of 7", { id: "run:1", duration: 1000 });
    });
    advance(800);
    expect(screen.getByRole("listitem")).not.toHaveAttribute("data-removed", "true");
    advance(300);
    expect(screen.getByRole("listitem")).toHaveAttribute("data-removed", "true");
  });

  it("updates a run toast in place instead of stacking a second one", async () => {
    render(<Toaster />);
    act(() => {
      toast.loading("Running Support Escalation", { id: "run:1", duration: null });
    });
    act(() => {
      toast.success("Support Escalation finished", { id: "run:1", duration: null });
    });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Support Escalation finished")).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveAttribute("data-tone", "success");
  });

  it("dismisses on the close button", async () => {
    const user = userEvent.setup();
    render(<Toaster />);
    act(() => {
      toast("Draft saved", { duration: null });
    });
    await user.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(screen.getByRole("listitem")).toHaveAttribute("data-removed", "true");
  });

  it("runs an action and closes, unless the action asks to stay", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const onKeep = vi.fn();
    render(<Toaster />);
    act(() => {
      toast.warning("Waiting for approval", {
        id: "a",
        duration: null,
        actions: [{ label: "Approve", onClick: onApprove }],
      });
      toast("Streaming", {
        id: "b",
        duration: null,
        actions: [{ label: "Reconnect", onClick: onKeep, keepOpen: true }],
      });
    });

    await user.click(screen.getByRole("button", { name: "Approve" }));
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(getToastsSnapshot().find((t) => t.id === "a")?.dismissed).toBe(true);

    await user.click(screen.getByRole("button", { name: "Reconnect" }));
    expect(onKeep).toHaveBeenCalledTimes(1);
    expect(getToastsSnapshot().find((t) => t.id === "b")?.dismissed).toBe(false);
  });

  it("puts a lone action on the title's line, and keeps actions under a description or in pairs", () => {
    render(<Toaster />);
    act(() => {
      toast("Approving Invoice follow-up", { id: "inline", duration: null, actions: [{ label: "Undo", onClick: () => {} }] });
      toast.error("Workflow run failed", {
        id: "described",
        description: "Store Knowledge Sync",
        duration: null,
        actions: [{ label: "View run", onClick: () => {} }],
      });
      toast.warning("Waiting for approval", {
        id: "pair",
        duration: null,
        actions: [
          { label: "Reject", onClick: () => {}, variant: "quiet" },
          { label: "Approve", onClick: () => {} },
        ],
      });
    });
    const rowOf = (text: string) => screen.getByText(text).parentElement!.parentElement!;
    const actionsOf = (name: string) => screen.getByRole("button", { name }).closest("[data-toast-actions]")!;

    // Inline: title, action, close in one centred row; no stacked margin.
    const inlineRow = rowOf("Approving Invoice follow-up");
    expect(inlineRow.className).toContain("items-center");
    expect(within(inlineRow).getAllByRole("button").map((b) => b.textContent || b.getAttribute("aria-label"))).toEqual([
      "Undo",
      "Dismiss notification",
    ]);
    expect(actionsOf("Undo").className).not.toContain("mt-2");

    // Stacked: the actions sit on their own right-aligned row under the text.
    for (const [title, action] of [
      ["Workflow run failed", "View run"],
      ["Waiting for approval", "Approve"],
    ]) {
      expect(rowOf(title).className).toContain("items-start");
      expect(rowOf(title).contains(actionsOf(action))).toBe(false);
      expect(actionsOf(action).className).toMatch(/\bmt-2\b.*\bjustify-end\b/);
    }
  });

  it("fires onDismiss when the toast goes away on its own", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<Toaster />);
    act(() => {
      toast("Draft saved", { duration: 500, onDismiss });
    });
    advance(500);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("focuses the stack on the hotkey, so toast actions stay keyboard-reachable", () => {
    render(<Toaster />);
    act(() => {
      toast.warning("Waiting for approval", { duration: null });
    });
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "F8" }));
    });
    expect(screen.getByRole("region", { name: /notifications/i })).toHaveFocus();
  });
});

describe("Toaster over an open dialog", () => {
  function renderOverDialog(onOpenChange = vi.fn()) {
    render(
      <>
        <Modal defaultOpen onOpenChange={onOpenChange}>
          <ModalContent>
            <ModalHeader><ModalTitle>Settings</ModalTitle></ModalHeader>
            <ModalBody>
              <input aria-label="Name" />
            </ModalBody>
          </ModalContent>
        </Modal>
        <Toaster />
      </>,
    );
    return { onOpenChange, name: screen.getByRole("textbox", { name: "Name" }) };
  }

  it("takes focus out of the dialog on the hotkey, and Escape hands it back without closing the dialog", async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    const { onOpenChange, name } = renderOverDialog();
    act(() => {
      toast.success("Member removed", { duration: null, actions: [{ label: "Undo", onClick: onUndo, keepOpen: true }] });
    });
    await waitFor(() => expect(name).toHaveFocus());

    await user.keyboard("{F8}");
    expect(screen.getByRole("region", { name: /notifications/i })).toHaveFocus();
    // A lone action sits before the close control, on the title's line.
    await user.tab();
    // The dialog's focus trap is paused, not pulling focus back.
    const undo = screen.getByRole("button", { name: "Undo" });
    expect(undo).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onUndo).toHaveBeenCalledTimes(1);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(name).toHaveFocus());
    expect(screen.getByRole("dialog", { name: "Settings" })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("gives the dialog its trap back once focus returns to it", async () => {
    const user = userEvent.setup();
    const { onOpenChange, name } = renderOverDialog();
    act(() => {
      toast("Draft saved", { duration: null });
    });
    await waitFor(() => expect(name).toHaveFocus());

    await user.keyboard("{F8}");
    await user.click(name);
    expect(name).toHaveFocus();
    // Trapped again: focus sent outside the dialog is pulled straight back in.
    act(() => screen.getByRole("button", { name: "Dismiss notification" }).focus());
    expect(name).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("Toaster live regions", () => {
  it("is already listening before the first toast arrives", () => {
    render(<Toaster />);

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("adds an error to the assertive region and every other tone to the polite one", () => {
    render(<Toaster />);
    const polite = screen.getByRole("status");
    const assertive = screen.getByRole("alert");

    act(() => {
      toast.success("Draft saved", { duration: null });
      toast.error("Run failed at Classify intent", { duration: null });
      toast.loading("Running Support Escalation", { duration: null });
    });

    expect(screen.getByRole("status")).toBe(polite);
    expect(screen.getByRole("alert")).toBe(assertive);
    expect(within(assertive).getByText("Run failed at Classify intent")).toBeInTheDocument();
    expect(within(assertive).queryByText("Draft saved")).toBeNull();
    expect(within(polite).getByText("Draft saved")).toBeInTheDocument();
    expect(within(polite).getByText("Running Support Escalation")).toBeInTheDocument();
    expect(within(polite).queryByText("Run failed at Classify intent")).toBeNull();
  });

  it("moves a run toast into the assertive region when it fails, without replaying its entrance", () => {
    render(<Toaster />);
    act(() => {
      toast.loading("Running Support Escalation", { id: "run:1", duration: null });
    });
    expect(within(screen.getByRole("status")).getByRole("listitem")).toHaveAttribute("data-mounted", "true");

    // An entrance is the toast mounting off-screen and then flipping in.
    const observer = new MutationObserver(() => {});
    observer.observe(screen.getByRole("alert"), {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-mounted"],
      attributeOldValue: true,
    });
    act(() => {
      toast.error("Run failed at Classify intent", { id: "run:1", duration: null });
    });
    const entrances = observer.takeRecords().filter((record) => record.oldValue === "false");
    observer.disconnect();

    const moved = within(screen.getByRole("alert")).getByRole("listitem");
    expect(moved).toHaveTextContent("Run failed at Classify intent");
    expect(entrances).toHaveLength(0);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("keeps focus on the same control when a toast moves region, and on the stack when that control is gone", () => {
    render(<Toaster />);
    const viewTrace = { label: "View trace", onClick: () => {}, keepOpen: true };
    act(() => {
      toast.loading("Running Support Escalation", { id: "run:1", duration: null, actions: [viewTrace] });
    });
    act(() => screen.getByRole("button", { name: "View trace" }).focus());

    act(() => {
      toast.error("Run failed at Classify intent", { id: "run:1", duration: null, actions: [viewTrace] });
    });
    expect(within(screen.getByRole("alert")).getByRole("button", { name: "View trace" })).toHaveFocus();

    act(() => {
      toast.success("Run recovered", { id: "run:1", duration: null, actions: [{ label: "Open run", onClick: () => {} }] });
    });
    // "View trace" is gone; focus stays in the stack rather than falling to <body>.
    expect(screen.getByRole("region", { name: /notifications/i })).toContainElement(document.activeElement as HTMLElement);
    expect(document.body).not.toHaveFocus();
  });
});
