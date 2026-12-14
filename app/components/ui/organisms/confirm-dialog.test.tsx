// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { holdExitAnimations } from "../../../../test/hold-exit-animations";
import { ConfirmDialog, type ConfirmDialogProps } from "./confirm-dialog";

/** A promise the test settles by hand, standing in for a network call. */
function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function Harness({ onConfirm, onClosed, ...props }: Partial<ConfirmDialogProps> & { onClosed?: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onClosed?.();
      }}
      title="Delete Renewals?"
      description="Members stay in the organization."
      confirmLabel="Delete team"
      onConfirm={onConfirm ?? (() => {})}
      {...props}
    />
  );
}

describe("ConfirmDialog", () => {
  it("is named by its title and closes after a synchronous confirm", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);
    expect(await screen.findByRole("dialog", { name: "Delete Renewals?" })).toHaveAccessibleDescription(
      "Members stay in the organization.",
    );
    await user.click(screen.getByRole("button", { name: "Delete team" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("stays open and busy while an async confirm runs, then closes when it resolves", async () => {
    const user = userEvent.setup();
    const call = deferred();
    const onClosed = vi.fn();
    render(<Harness onConfirm={() => call.promise} onClosed={onClosed} />);
    await user.click(await screen.findByRole("button", { name: "Delete team" }));

    expect(screen.getByRole("dialog")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Delete team" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(onClosed).not.toHaveBeenCalled();

    call.resolve();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it("keeps the dialog open with an error and live buttons when the confirm rejects", async () => {
    const user = userEvent.setup();
    const call = deferred();
    const onClosed = vi.fn();
    render(<Harness onConfirm={() => call.promise} onClosed={onClosed} />);
    await user.click(await screen.findByRole("button", { name: "Delete team" }));

    call.reject(new Error("409"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(screen.getByRole("dialog")).not.toHaveAttribute("aria-busy");
    const confirm = screen.getByRole("button", { name: "Delete team" });
    expect(confirm).toBeEnabled();
    await waitFor(() => expect(confirm).toHaveFocus());
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(onClosed).not.toHaveBeenCalled();
  });

  it("honours a busy state the caller tracks", async () => {
    render(<Harness busy />);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Delete team" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });

  it("starts focus on Cancel for a destructive confirm and on the confirm otherwise", async () => {
    const { unmount } = render(<Harness tone="destructive" />);
    await screen.findByRole("dialog");
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus());
    unmount();

    render(<Harness confirmLabel="Publish" />);
    await screen.findByRole("dialog");
    await waitFor(() => expect(screen.getByRole("button", { name: "Publish" })).toHaveFocus());
  });

  it("starts on Cancel when asked, so a stray Enter cannot take an irreversible action", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onClosed = vi.fn();
    render(<Harness startOnCancel confirmLabel="Restore" onConfirm={onConfirm} onClosed={onClosed} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus());
    await user.keyboard("{Enter}");
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it("confirms once on a double click, while the dialog is still animating out", async () => {
    holdExitAnimations();
    // jsdom ignores inert, so this reaches the button the way a keyboard Enter on it would.
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} confirmLabel="Regenerate secret" />);
    const confirm = await screen.findByRole("button", { name: "Regenerate secret" });

    await user.dblClick(confirm);
    expect(screen.getByRole("dialog", { hidden: true })).toHaveAttribute("data-state", "closed");
    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("confirms once when a second press lands after an async confirm resolved, and again once reopened", async () => {
    holdExitAnimations();
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onConfirm = vi.fn(() => Promise.resolve());
    function Reopenable() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Rotate again
          </button>
          <ConfirmDialog
            open={open}
            onOpenChange={setOpen}
            title="Regenerate webhook secret"
            confirmLabel="Regenerate secret"
            onConfirm={onConfirm}
          />
        </>
      );
    }
    render(<Reopenable />);
    const confirm = await screen.findByRole("button", { name: "Regenerate secret" });
    await user.click(confirm);
    await waitFor(() => expect(screen.getByRole("dialog", { hidden: true })).toHaveAttribute("data-state", "closed"));
    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Rotate again", hidden: true }));
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveAttribute("data-state", "open"));
    await user.click(screen.getByRole("button", { name: "Regenerate secret" }));
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it("closes from Cancel without confirming", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} cancelLabel="Keep team" />);
    await user.click(await screen.findByRole("button", { name: "Keep team" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
