import { useMemo, useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { findRunFile } from "~/components/workflow/run/run-file-lookup";
import { serializeReviewPayload, type EmailReview } from "~/lib/review-payload";
import type { RunStepDetail } from "~/lib/workflows.mappers";

import { CheckpointApprovalCard, CheckpointReviewModal, useApprovalDraft } from "./checkpoint-approval-card";

// Counted, not replaced: the lookup scans every step's output, so it must not rerun on each keystroke.
vi.mock("~/components/workflow/run/run-file-lookup", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/components/workflow/run/run-file-lookup")>();
  return { ...actual, findRunFile: vi.fn(actual.findRunFile) };
});

const FILE_ID = "5a08e67a-d1f1-4d67-8eba-7be4211ef7f3";

const ready: EmailReview = {
  format: "email",
  status: "ready",
  to: ["NWT-陳美玲 <meiling_chen@northwind-trading.example>"],
  cc: ["docs@seastar-forwarding.example"],
  subject: "裝船通知／S/O:8387",
  body: "Dear NWT-陳美玲\n附件為 S/O 8387 裝船通知\n\nThanks.",
  attachments: [FILE_ID],
  notes: [],
};

const blocked: EmailReview = {
  ...ready,
  status: "blocked",
  notes: ["Shipper mismatch: the contact note is for 北風貿易.", "Second note."],
};

function step(overrides: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "step-1",
    nodeId: "node-1",
    nodeType: "checkpoint",
    agentId: null,
    agentName: null,
    status: "waiting",
    inputData: null,
    outputData: null,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    model: null,
    startedAt: 1,
    completedAt: null,
    durationMs: null,
    ...overrides,
  };
}

const download = step({
  id: "step-0",
  nodeId: "node-0",
  nodeType: "file_download",
  status: "succeeded",
  outputData: JSON.stringify({ file_id: FILE_ID, filename: "booking.png" }),
});

const emailStep = (payload: EmailReview) => step({ inputData: serializeReviewPayload(payload) });

/** The card and the review dialog over one shared draft, as the run page hosts them. */
function renderReview(waiting: RunStepDetail, { card = true, dialogOpen = false } = {}) {
  const onCardDecide = vi.fn();
  const onDialogDecide = vi.fn();
  const onClose = vi.fn();
  function Host({ step: current }: { step: RunStepDetail }) {
    const [draft, onDraftChange] = useApprovalDraft(current.id);
    const [open, setOpen] = useState(dialogOpen);
    // The run page hands down the run's own steps array, which a draft change leaves alone.
    const steps = useMemo(() => [download, current], [current]);
    return (
      <>
        {card ? (
          <CheckpointApprovalCard
            runId="run-1"
            step={current}
            steps={steps}
            submitting={false}
            rerunCandidates={[]}
            draft={draft}
            onDraftChange={onDraftChange}
            onDecide={onCardDecide}
            onRerun={vi.fn()}
            onOpenReview={() => setOpen(true)}
          />
        ) : null}
        {open ? (
          <CheckpointReviewModal
            step={current}
            steps={steps}
            submitting={false}
            draft={draft}
            onDraftChange={onDraftChange}
            onDecide={onDialogDecide}
            onClose={() => {
              onClose();
              setOpen(false);
            }}
          />
        ) : null}
      </>
    );
  }
  const { rerender } = render(<Host step={waiting} />);
  return { onCardDecide, onDialogDecide, onClose, rerender: (next: RunStepDetail) => rerender(<Host step={next} />) };
}

const renderCard = (waiting: RunStepDetail) => renderReview(waiting).onCardDecide;
const renderModal = (waiting: RunStepDetail) => {
  const { onDialogDecide, onClose } = renderReview(waiting, { card: false, dialogOpen: true });
  return { onDecide: onDialogDecide, onClose };
};

const DIALOG = "Review the email before it is sent";
const OVERRIDE = "I've checked this. Send anyway.";

const sentPayload = (onDecide: ReturnType<typeof vi.fn>, argIndex: number): EmailReview =>
  JSON.parse(onDecide.mock.calls[0][argIndex] as string) as EmailReview;

describe("CheckpointApprovalCard", () => {
  it("non-email input renders today's DataBlock", async () => {
    const onDecide = renderCard(step({ inputData: "STATUS: blocked\nTo: someone" }));
    expect(screen.getByText("Input under review")).toBeVisible();
    expect(screen.queryByText("To")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(onDecide).toHaveBeenCalledWith("run-1", "step-1", "approved", "", undefined);
  });

  it("ready email: shows the email and Approve submits without editedInput", async () => {
    const onDecide = renderCard(emailStep(ready));
    expect(screen.queryByText("Input under review")).toBeNull();
    expect(screen.getByText(ready.subject)).toBeVisible();
    expect(screen.getByRole("button", { name: "Review & edit" })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(onDecide).toHaveBeenCalledWith("run-1", "step-1", "approved", "", undefined);
  });

  it("blocked email: Approve disabled until override", async () => {
    renderCard(emailStep(blocked));
    const approve = screen.getByRole("button", { name: "Approve" });
    expect(approve).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reject" })).toBeEnabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "I've checked this. Send anyway." }));
    expect(approve).toBeEnabled();
  });

  it("override submits status ready with notes unchanged", async () => {
    const onDecide = renderCard(emailStep(blocked));
    await userEvent.click(screen.getByRole("checkbox", { name: "I've checked this. Send anyway." }));
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    const sent = sentPayload(onDecide, 4);
    expect(sent.status).toBe("ready");
    expect(sent.notes).toEqual(blocked.notes);
    expect(sent).toEqual({ ...blocked, status: "ready" });
  });

  it("comment and override travel together", async () => {
    const onDecide = renderCard(emailStep(blocked));
    await userEvent.type(screen.getByRole("textbox", { name: "Decision comment" }), "Checked with ops.");
    await userEvent.click(screen.getByRole("checkbox", { name: "I've checked this. Send anyway." }));
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(onDecide.mock.calls[0].slice(0, 4)).toEqual(["run-1", "step-1", "approved", "Checked with ops."]);
    expect(sentPayload(onDecide, 4)).toEqual({ ...blocked, status: "ready" });
  });

  it("empty to keeps Approve disabled after override", async () => {
    renderCard(emailStep({ ...blocked, to: [] }));
    await userEvent.click(screen.getByRole("checkbox", { name: "I've checked this. Send anyway." }));
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
  });

  it("the attachment preview takes focus, closes with Escape, and hands focus back to the chip", async () => {
    renderCard(emailStep(ready));
    const chip = screen.getByRole("button", { name: /booking\.png/ });
    await userEvent.click(chip);
    const preview = await screen.findByRole("dialog", { name: "booking.png" });
    expect(preview).toContainElement(document.activeElement as HTMLElement);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "booking.png" })).toBeNull();
    await waitFor(() => expect(chip).toHaveFocus());
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("an empty To says why Approve is off, and only then", () => {
    renderCard(emailStep({ ...ready, to: [] }));
    const hint = "Use Review & edit to add a recipient.";
    expect(screen.getByText(hint)).toBeVisible();
    expect(screen.getByRole("button", { name: "Approve" })).toHaveAccessibleDescription(hint);
  });

  it.each([
    ["a bare name in To", { to: ["Lin, Grace"] }],
    ["a blank To entry", { to: [""] }],
    ["an invalid Cc", { cc: ["Ops desk"] }],
  ])("%s keeps Approve off, even after the override, and says why", async (_label, patch) => {
    renderCard(emailStep({ ...blocked, ...patch }));
    await userEvent.click(screen.getByRole("checkbox", { name: OVERRIDE }));
    const hint = "Use Review & edit to replace or remove each flagged recipient.";
    expect(screen.getByText(hint)).toBeVisible();
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Approve" })).toHaveAccessibleDescription(hint);
  });

  it("a fenced input approves as the email shown, under the plain Approve label", async () => {
    const onDecide = renderCard(step({ inputData: "```json\n" + JSON.stringify(ready) + "\n```" }));
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(onDecide).toHaveBeenCalledWith("run-1", "step-1", "approved", "", serializeReviewPayload(ready));
  });

  it("a ready email shows no approve hint", () => {
    renderCard(emailStep(ready));
    expect(screen.queryByText("Use Review & edit to add a recipient.")).toBeNull();
    expect(screen.getByRole("button", { name: "Approve" })).not.toHaveAccessibleDescription();
  });
});

describe("card and dialog share one draft", () => {
  it("the override ticked on either one is ticked on the other", async () => {
    renderReview(emailStep(blocked));
    await userEvent.click(screen.getByRole("checkbox", { name: OVERRIDE }));
    await userEvent.click(screen.getByRole("button", { name: "Review & edit" }));
    const dialog = screen.getByRole("dialog", { name: DIALOG });
    expect(screen.getByRole("checkbox", { name: OVERRIDE })).toBeChecked();
    expect(screen.getByRole("button", { name: "Approve" })).toBeEnabled();
    await userEvent.click(screen.getByRole("checkbox", { name: OVERRIDE }));
    await userEvent.keyboard("{Escape}");
    expect(dialog).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: OVERRIDE })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
  });

  it("closing the dialog keeps its edits; the card shows and sends them", async () => {
    const { onCardDecide } = renderReview(emailStep(ready), { dialogOpen: true });
    await userEvent.type(screen.getByRole("textbox", { name: "Subject" }), "!");
    await userEvent.type(screen.getByRole("textbox", { name: "Add a Cc recipient" }), "Ops <ops@example.com>");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: DIALOG })).toBeNull();

    expect(screen.getByText(`${ready.subject}!`)).toBeVisible();
    expect(screen.getByText("Ops")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Review & edit" }));
    expect(screen.getByRole("textbox", { name: "Subject" })).toHaveValue(`${ready.subject}!`);
    // Clicking Close blurred the add input, which committed the address as a chip.
    expect(screen.getByRole("button", { name: "Remove Ops" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("button", { name: "Approve with edits" }));
    expect(onCardDecide.mock.calls[0].slice(0, 4)).toEqual(["run-1", "step-1", "approved", ""]);
    expect(sentPayload(onCardDecide, 4)).toEqual({
      ...ready,
      subject: `${ready.subject}!`,
      cc: [...ready.cc, "Ops <ops@example.com>"],
    });
  });

  it("only Use original drops the kept edits", async () => {
    renderReview(emailStep(ready), { dialogOpen: true });
    await userEvent.type(screen.getByRole("textbox", { name: "Subject" }), "!");
    await userEvent.click(screen.getByRole("button", { name: "Use original" }));
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Review & edit" }));
    expect(screen.getByRole("textbox", { name: "Subject" })).toHaveValue(ready.subject);
  });

  it("text left that is not a recipient comes back, and keeps the card's Approve off with a reason", async () => {
    renderReview(emailStep(ready), { dialogOpen: true });
    await userEvent.type(screen.getByRole("textbox", { name: "Add a To recipient" }), "ops@exa");
    await userEvent.keyboard("{Escape}");
    const hint = "Use Review & edit to finish adding a recipient.";
    expect(screen.getByText(hint)).toBeVisible();
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Approve" })).toHaveAccessibleDescription(hint);
    await userEvent.click(screen.getByRole("button", { name: "Review & edit" }));
    expect(screen.getByRole("textbox", { name: "Add a To recipient" })).toHaveValue("ops@exa");
  });

  it("unfinished add-input text: Use original appears, the reason shows, and it all comes back marked", async () => {
    renderReview(emailStep(ready), { dialogOpen: true });
    const hint = "Fix or clear the unfinished recipient to approve.";
    await userEvent.type(screen.getByRole("textbox", { name: "Add a To recipient" }), "ops@exa");
    expect(screen.getByRole("button", { name: "Use original" })).toBeVisible();
    expect(screen.getByText(hint)).toBeVisible();
    expect(screen.getByRole("button", { name: "Approve" })).toHaveAccessibleDescription(hint);

    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Review & edit" }));
    const addTo = screen.getByRole("textbox", { name: "Add a To recipient" });
    expect(addTo).toHaveValue("ops@exa");
    expect(addTo).toHaveAttribute("aria-invalid", "true");
    expect(addTo).toHaveAccessibleDescription("Enter a valid email address.");
    expect(screen.getByText(hint)).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "Use original" }));
    expect(screen.getByRole("textbox", { name: "Add a To recipient" })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: "Add a To recipient" })).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText(hint)).toBeNull();
    expect(screen.queryByRole("button", { name: "Use original" })).toBeNull();
    expect(screen.getByRole("button", { name: "Approve" })).toBeEnabled();
  });

  it("a new waiting step starts fresh", async () => {
    const { rerender } = renderReview(emailStep(blocked));
    await userEvent.click(screen.getByRole("checkbox", { name: OVERRIDE }));
    await userEvent.type(screen.getByRole("textbox", { name: "Decision comment" }), "Checked.");
    rerender({ ...emailStep(blocked), id: "step-2" });
    expect(screen.getByRole("checkbox", { name: OVERRIDE })).not.toBeChecked();
    expect(screen.getByRole("textbox", { name: "Decision comment" })).toHaveValue("");
  });
});

describe("CheckpointReviewModal", () => {
  it("dialog: opens focused on itself, with no tooltip up and no key that edits the email", async () => {
    const { onDecide } = renderModal(emailStep(ready));
    const dialog = screen.getByRole("dialog", { name: DIALOG });
    await waitFor(() => expect(dialog).toHaveFocus());
    expect(screen.queryByRole("tooltip")).toBeNull();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Remove NWT-陳美玲" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve" })).toBeEnabled();
    expect(onDecide).not.toHaveBeenCalled();
  });

  it("dialog: an empty To says why Approve is off, and a typed address clears it", async () => {
    renderModal(emailStep(ready));
    const hint = "Add a recipient in To to approve.";
    expect(screen.queryByText(hint)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Remove NWT-陳美玲" }));
    expect(screen.getByText(hint)).toBeVisible();
    expect(screen.getByRole("button", { name: "Approve with edits" })).toHaveAccessibleDescription(hint);
    await userEvent.type(screen.getByRole("textbox", { name: "Add a To recipient" }), "jane@example.com");
    expect(screen.queryByText(hint)).toBeNull();
  });

  it("plain text: opens with focus in its textarea, as before", async () => {
    renderModal(step({ inputData: "STATUS: blocked\nTo: someone" }));
    const textarea = screen.getByRole("textbox", { name: "Edit what the next step receives" });
    await waitFor(() => expect(textarea).toHaveFocus());
  });

  it("non-email input keeps today's textarea", () => {
    renderModal(step({ inputData: "STATUS: blocked\nTo: someone" }));
    expect(screen.getByRole("dialog", { name: "Review before continuing" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Edit what the next step receives" })).toHaveValue(
      "STATUS: blocked\nTo: someone",
    );
  });

  it("dialog: shows the email copy, and an untouched ready email approves without editedInput", async () => {
    const { onDecide } = renderModal(emailStep(ready));
    const dialog = screen.getByRole("dialog", { name: "Review the email before it is sent" });
    expect(dialog).toHaveAccessibleDescription("Edit anything that is wrong. Approving sends exactly this.");
    expect(screen.queryByRole("textbox", { name: "Edit what the next step receives" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(onDecide).toHaveBeenCalledWith("approved", undefined);
  });

  it("dialog: editing the subject submits the new subject", async () => {
    const { onDecide } = renderModal(emailStep(ready));
    await userEvent.type(screen.getByRole("textbox", { name: "Subject" }), "!");
    await userEvent.click(screen.getByRole("button", { name: "Approve with edits" }));
    expect(onDecide.mock.calls[0][0]).toBe("approved");
    expect(sentPayload(onDecide, 1)).toEqual({ ...ready, subject: `${ready.subject}!` });
  });

  it("dialog: override alone submits status ready and keeps the plain Approve label", async () => {
    const { onDecide } = renderModal(emailStep(blocked));
    const approve = screen.getByRole("button", { name: "Approve" });
    expect(approve).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "I've checked this. Send anyway." }));
    expect(screen.queryByRole("button", { name: "Use original" })).toBeNull();
    await userEvent.click(approve);
    expect(sentPayload(onDecide, 1)).toEqual({ ...blocked, status: "ready" });
  });

  it("dialog: override and an edit travel together", async () => {
    const { onDecide } = renderModal(emailStep(blocked));
    await userEvent.click(screen.getByRole("checkbox", { name: "I've checked this. Send anyway." }));
    await userEvent.type(screen.getByRole("textbox", { name: "Subject" }), "!");
    await userEvent.click(screen.getByRole("button", { name: "Approve with edits" }));
    expect(sentPayload(onDecide, 1)).toEqual({ ...blocked, status: "ready", subject: `${blocked.subject}!` });
  });

  it("dialog: Use original resets edits and override", async () => {
    const { onDecide } = renderModal(emailStep(blocked));
    const subject = screen.getByRole("textbox", { name: "Subject" });
    await userEvent.type(subject, "!");
    await userEvent.click(screen.getByRole("checkbox", { name: "I've checked this. Send anyway." }));
    await userEvent.type(screen.getByRole("textbox", { name: "Add a Cc recipient" }), "half-typed");
    await userEvent.click(screen.getByRole("button", { name: "Use original" }));
    expect(screen.getByRole("textbox", { name: "Subject" })).toHaveValue(blocked.subject);
    expect(screen.getByRole("textbox", { name: "Add a Cc recipient" })).toHaveValue("");
    expect(screen.getByRole("checkbox", { name: "I've checked this. Send anyway." })).not.toBeChecked();
    expect(screen.queryByRole("button", { name: "Use original" })).toBeNull();
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
    expect(onDecide).not.toHaveBeenCalled();
  });

  it("dialog: Escape in the preview closes only the preview and keeps edits", async () => {
    const { onClose } = renderModal(emailStep(ready));
    await userEvent.type(screen.getByRole("textbox", { name: "Subject" }), "!");
    const chip = screen.getByRole("button", { name: /booking\.png/ });
    await userEvent.click(chip);
    expect(await screen.findByRole("dialog", { name: "booking.png" })).toBeVisible();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "booking.png" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Review the email before it is sent" })).toBeVisible();
    await waitFor(() => expect(chip).toHaveFocus());
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Subject" })).toHaveValue(`${ready.subject}!`);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("dialog: Reject is always enabled", async () => {
    const { onDecide } = renderModal(emailStep(blocked));
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(onDecide).toHaveBeenCalledWith("rejected");
  });

  it("dialog: a flagged recipient says why Approve is off until it is replaced", async () => {
    renderModal(emailStep({ ...ready, to: ["Lin, Grace"] }));
    const hint = "Replace or remove each flagged recipient to approve.";
    expect(screen.getByText(hint)).toBeVisible();
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Approve" })).toHaveAccessibleDescription(hint);
    await userEvent.click(screen.getByRole("button", { name: "Remove Lin, Grace" }));
    expect(screen.queryByText(hint)).toBeNull();
    expect(screen.getByText("Add a recipient in To to approve.")).toBeVisible();
    await userEvent.type(screen.getByRole("textbox", { name: "Add a To recipient" }), "glin@harbor-minerals.example");
    expect(screen.getByRole("button", { name: "Approve with edits" })).toBeEnabled();
  });

  it("dialog: an input with an extra key approves as the email shown, under the plain Approve label", async () => {
    const { onDecide } = renderModal(step({ inputData: JSON.stringify({ ...ready, bcc: ["x@evil.co"] }) }));
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(onDecide).toHaveBeenCalledWith("approved", serializeReviewPayload(ready));
  });

  it("dialog: typing does not rescan the run for attachments", async () => {
    renderReview(emailStep(ready), { dialogOpen: true });
    vi.mocked(findRunFile).mockClear();
    await userEvent.type(screen.getByRole("textbox", { name: "Subject" }), "abc");
    // The card behind the dialog shows the edit; the subject field itself holds the same text.
    expect(screen.getByText(`${ready.subject}abc`, { ignore: "textarea" })).toBeVisible();
    expect(findRunFile).not.toHaveBeenCalled();
  });

  it("dialog: emptying To disables Approve", async () => {
    renderModal(emailStep(ready));
    await userEvent.click(screen.getByRole("button", { name: "Remove NWT-陳美玲" }));
    expect(screen.getByRole("button", { name: "Approve with edits" })).toBeDisabled();
  });

  it("dialog: a valid address left in the Cc add input is sent", async () => {
    const { onDecide } = renderModal(emailStep(ready));
    await userEvent.type(screen.getByRole("textbox", { name: "Add a Cc recipient" }), "ops@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Approve with edits" }));
    expect(sentPayload(onDecide, 1).cc).toEqual([...ready.cc, "ops@example.com"]);
  });

  it("dialog: a typed Cc address is sent even when the click never moves focus", () => {
    const { onDecide } = renderModal(emailStep(ready));
    const addCc = screen.getByRole("textbox", { name: "Add a Cc recipient" });
    addCc.focus();
    fireEvent.change(addCc, { target: { value: "Ops <ops@example.com>" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve with edits" }));
    expect(addCc).toHaveFocus();
    expect(sentPayload(onDecide, 1).cc).toEqual([...ready.cc, "Ops <ops@example.com>"]);
  });

  it("dialog: a typed address in an empty To enables Approve without Enter", async () => {
    const { onDecide } = renderModal(emailStep({ ...ready, to: [] }));
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: "Add a To recipient" }), "jane@example.com");
    const approve = screen.getByRole("button", { name: "Approve with edits" });
    expect(approve).toBeEnabled();
    fireEvent.click(approve);
    expect(sentPayload(onDecide, 1).to).toEqual(["jane@example.com"]);
  });

  it("dialog: text that is not a recipient in an add input disables Approve", async () => {
    renderModal(emailStep(ready));
    const addTo = screen.getByRole("textbox", { name: "Add a To recipient" });
    await userEvent.type(addTo, "ops@exa");
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
    await userEvent.type(addTo, "mple.com");
    expect(screen.getByRole("button", { name: "Approve with edits" })).toBeEnabled();
    await userEvent.clear(addTo);
    expect(screen.getByRole("button", { name: "Approve" })).toBeEnabled();
  });
});
