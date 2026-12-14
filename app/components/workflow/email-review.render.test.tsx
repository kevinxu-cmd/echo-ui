import { useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { RunFileRef } from "~/components/workflow/run/run-file-lookup";
import type { EmailReview } from "~/lib/review-payload";

import { EmailReviewEditor, EmailReviewSheet, EmailReviewWarning } from "./email-review";

const FILE_ID = "5a08e67a-d1f1-4d67-8eba-7be4211ef7f3";
const file: RunFileRef = { fileId: FILE_ID, filename: "裝船通知 公版 (edited)-edited.pdf" };

const fixture: EmailReview = {
  format: "email",
  status: "ready",
  to: ["NWT-陳美玲 <meiling_chen@northwind-trading.example>"],
  cc: ['"Lin, Grace 林雅婷" <glin@harbor-minerals.example>', "docs@seastar-forwarding.example"],
  subject: "裝船通知／範例實業有限公司／NORTHWIND STAR V-012E／S/O:8387／結關:09/11",
  body: "Dear NWT-陳美玲\n附件為 S/O 8387 裝船通知，結關日 09/11\n\nThanks.",
  attachments: [FILE_ID],
  notes: [],
};

const blocked: EmailReview = {
  ...fixture,
  status: "blocked",
  notes: ["Shipper mismatch: the contact note is for 北風貿易.", "Second note.", "Third note."],
};

describe("EmailReviewSheet", () => {
  it("shows the email", () => {
    render(<EmailReviewSheet payload={fixture} resolveFile={() => file} onPreview={vi.fn()} />);
    expect(screen.getByText("NWT-陳美玲")).toBeVisible();
    expect(screen.getByText("Lin, Grace 林雅婷")).toBeVisible();
    expect(screen.getByText("docs@seastar-forwarding.example")).toBeVisible();
    expect(screen.getByText(fixture.subject)).toBeVisible();
    expect(screen.getByText("裝船通知 公版 (edited)-edited.pdf")).toBeVisible();
    // The body keeps its line breaks, including the empty line.
    expect(screen.getByText(/Thanks\./).textContent).toBe(fixture.body);
  });

  it("calls onPreview with the file", async () => {
    const onPreview = vi.fn();
    render(<EmailReviewSheet payload={fixture} resolveFile={() => file} onPreview={onPreview} />);
    await userEvent.click(screen.getByRole("button", { name: /裝船通知 公版/ }));
    expect(onPreview).toHaveBeenCalledWith(file);
  });

  it("shows the missing attachment state when the file itself cannot be read", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("gone", { status: 404 })));
    render(<EmailReviewSheet payload={fixture} resolveFile={() => null} onPreview={vi.fn()} />);
    // The error tone, on the token that clears 4.5:1 on the red tint in both themes.
    expect(await screen.findByText("Attachment not found in this run")).toHaveClass("text-[var(--accent-dark-red)]");
    expect(screen.queryByRole("button", { name: /Attachment not found/ })).toBeNull();
    vi.unstubAllGlobals();
  });

  it("names an attachment no step output names from the file's own download, so it still opens", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("", {
        headers: { "content-disposition": "inline; filename=\"__.pdf\"; filename*=UTF-8''%E8%A3%9D%E8%88%B9.pdf" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const onPreview = vi.fn();
    render(<EmailReviewSheet payload={fixture} resolveFile={() => null} onPreview={onPreview} />);
    await userEvent.click(await screen.findByRole("button", { name: /裝船\.pdf/ }));
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/workflow-run-file/${fixture.attachments[0]}`);
    expect(onPreview).toHaveBeenCalledWith({ fileId: fixture.attachments[0], filename: "裝船.pdf" });
    vi.unstubAllGlobals();
  });

  it("shows the To address inline and keeps the Cc address for assistive tech", () => {
    render(<EmailReviewSheet payload={fixture} resolveFile={() => file} onPreview={vi.fn()} />);
    expect(screen.getByText("meiling_chen@northwind-trading.example")).not.toHaveClass("sr-only");
    const ccAddress = screen.getByText("glin@harbor-minerals.example");
    expect(ccAddress).toHaveClass("sr-only");
    expect(screen.getByText("Lin, Grace 林雅婷").closest("[tabindex]")).toHaveTextContent(
      "Lin, Grace 林雅婷glin@harbor-minerals.example",
    );
  });

  it("keeps a To name whole and gives up the address first", () => {
    render(<EmailReviewSheet payload={fixture} resolveFile={() => file} onPreview={vi.fn()} />);
    // No layout in jsdom: the address grows from a zero basis, so it only takes the width the name leaves.
    expect(screen.getByText("meiling_chen@northwind-trading.example")).toHaveClass("flex-1", "min-w-0", "truncate");
    expect(screen.getByText("NWT-陳美玲").className).not.toMatch(/flex|shrink|basis/);
  });

  it("gives every chip a focusable tooltip with the full recipient", async () => {
    render(
      <>
        <button type="button">Before</button>
        <EmailReviewSheet payload={fixture} resolveFile={() => file} onPreview={vi.fn()} />
      </>,
    );
    screen.getByRole("button", { name: "Before" }).focus();
    await userEvent.tab();
    expect(screen.getByText("NWT-陳美玲").closest("[tabindex]")).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("NWT-陳美玲 <meiling_chen@northwind-trading.example>");
    await userEvent.tab();
    expect(await screen.findByRole("tooltip", { name: "Lin, Grace 林雅婷 <glin@harbor-minerals.example>" })).toBeInTheDocument();
  });

  it("names the file in the attachment tooltip", async () => {
    render(
      <>
        <button type="button">Before</button>
        <EmailReviewSheet payload={{ ...fixture, to: [], cc: [] }} resolveFile={() => file} onPreview={vi.fn()} />
      </>,
    );
    screen.getByRole("button", { name: "Before" }).focus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: /裝船通知 公版/ })).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Preview 裝船通知 公版 (edited)-edited.pdf");
  });

  it("opens no chip tooltip when a script hands focus back, as the preview does on close", () => {
    render(<EmailReviewSheet payload={fixture} resolveFile={() => file} onPreview={vi.fn()} />);
    const attachment = screen.getByRole("button", { name: /裝船通知 公版/ });
    act(() => attachment.focus());
    expect(attachment).toHaveFocus();
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => attachment.blur());
    const chip = screen.getByText("NWT-陳美玲").closest<HTMLElement>("[tabindex]");
    act(() => chip?.focus());
    expect(chip).toHaveFocus();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("badges a PDF attachment and keeps the file icon for other types", () => {
    const photo: RunFileRef = { fileId: "photo", filename: "booking.png" };
    render(
      <EmailReviewSheet
        payload={{ ...fixture, attachments: [FILE_ID, "0f9e8d7c-6b5a-4f3e-8d2c-1b0a9f8e7d6c"] }}
        resolveFile={(id) => (id === FILE_ID ? file : photo)}
        onPreview={vi.fn()}
      />,
    );
    const pdf = screen.getByRole("button", { name: /裝船通知 公版/ });
    expect(within(pdf).getByText("PDF")).toBeVisible();
    expect(pdf).toHaveAccessibleName("裝船通知 公版 (edited)-edited.pdf");
    const png = screen.getByRole("button", { name: "booking.png" });
    expect(within(png).queryByText("PDF")).toBeNull();
    expect(png.querySelector("svg")).not.toBeNull();
  });

  it("flags a To or Cc entry that is not an email address, in red and in words", () => {
    render(
      <EmailReviewSheet
        payload={{ ...fixture, to: [...fixture.to, "Lin, Grace", ""], cc: ["Ops desk"] }}
        resolveFile={() => file}
        onPreview={vi.fn()}
      />,
    );
    const red = "text-[var(--accent-dark-red)]";
    const bareName = screen.getByText("Lin, Grace").closest("[tabindex]");
    expect(bareName).toHaveClass(red);
    expect(bareName).toHaveTextContent("Lin, GraceNot an email address");
    expect(screen.getByText("Blank").closest("[tabindex]")).toHaveClass(red);
    expect(screen.getByText("Ops desk").closest("[tabindex]")).toHaveClass(red);
    expect(screen.getByText("NWT-陳美玲").closest("[tabindex]")).not.toHaveClass(red);
  });

  it("hides an empty Cc row and shows None for an empty To and Subject", () => {
    render(
      <EmailReviewSheet payload={{ ...fixture, to: [], cc: [], subject: "" }} resolveFile={() => file} onPreview={vi.fn()} />,
    );
    expect(screen.queryByText("Cc")).toBeNull();
    expect(screen.getAllByText("None")).toHaveLength(2);
  });
});

describe("EmailReviewWarning", () => {
  it("blocked: shows the override checkbox", async () => {
    const onOverriddenChange = vi.fn();
    render(<EmailReviewWarning payload={blocked} overridden={false} onOverriddenChange={onOverriddenChange} />);
    expect(screen.getByText("The drafting step says not to send this email")).toBeVisible();
    const box = screen.getByRole("checkbox", { name: "I've checked this. Send anyway." });
    expect(box).not.toBeChecked();
    await userEvent.click(box);
    expect(onOverriddenChange).toHaveBeenCalledWith(true);
  });

  it("blocked and overridden: the box is ticked and unticks", async () => {
    const onOverriddenChange = vi.fn();
    render(<EmailReviewWarning payload={blocked} overridden onOverriddenChange={onOverriddenChange} />);
    const box = screen.getByRole("checkbox", { name: "I've checked this. Send anyway." });
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(onOverriddenChange).toHaveBeenCalledWith(false);
  });

  it("blocked and read-only: the banner without the checkbox", () => {
    render(<EmailReviewWarning payload={blocked} />);
    // Balanced, so a narrow card never leaves one word alone on the second line.
    expect(screen.getByText("The drafting step says not to send this email")).toHaveClass("text-balance");
    expect(screen.getByText(blocked.notes[0])).toBeVisible();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("ready with notes: no checkbox", () => {
    render(
      <EmailReviewWarning payload={{ ...fixture, notes: ["Check the cut-off date."] }} overridden={false} onOverriddenChange={vi.fn()} />,
    );
    expect(screen.getByText("Check the cut-off date.")).toBeVisible();
    expect(screen.queryByText("The drafting step says not to send this email")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("ready without notes: renders nothing", () => {
    const { container } = render(
      <EmailReviewWarning payload={fixture} overridden={false} onOverriddenChange={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("expands and collapses more notes without losing focus", async () => {
    render(<EmailReviewWarning payload={blocked} overridden={false} onOverriddenChange={vi.fn()} />);
    expect(screen.getByText(blocked.notes[0])).toBeVisible();
    expect(screen.queryByText("Second note.")).toBeNull();
    const toggle = screen.getByRole("button", { name: "2 more notes" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(screen.getByText("Second note.")).toBeVisible();
    expect(screen.getByText("Third note.")).toBeVisible();
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAccessibleName("Show fewer notes");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(toggle);
    expect(screen.queryByText("Second note.")).toBeNull();
    expect(toggle).toHaveAccessibleName("2 more notes");
  });

  it("blocked without notes: no empty list", () => {
    render(<EmailReviewWarning payload={{ ...blocked, notes: [] }} overridden={false} onOverriddenChange={vi.fn()} />);
    expect(screen.getByRole("checkbox")).toBeVisible();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("uses the singular for one more note", () => {
    render(
      <EmailReviewWarning payload={{ ...blocked, notes: ["One.", "Two."] }} overridden={false} onOverriddenChange={vi.fn()} />,
    );
    expect(screen.getByRole("button", { name: "1 more note" })).toBeVisible();
  });
});

describe("EmailReviewEditor", () => {
  it("keeps the subject one line of text however it is typed or pasted", async () => {
    const onChange = vi.fn();
    render(<EmailReviewEditor value={{ ...fixture, subject: "" }} onChange={onChange} resolveFile={() => file} onPreview={vi.fn()} />);
    const subject = screen.getByRole("textbox", { name: "Subject" });
    await userEvent.type(subject, "{Enter}");
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(subject);
    await userEvent.paste("Booking\r\nconfirmation");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ subject: "Booking confirmation" }));
  });

  it("editor removes a recipient", async () => {
    const onChange = vi.fn();
    render(<EmailReviewEditor value={fixture} onChange={onChange} resolveFile={() => file} onPreview={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Remove Lin, Grace 林雅婷" }));
    expect(onChange).toHaveBeenCalledWith({ ...fixture, cc: ["docs@seastar-forwarding.example"] });
  });

  it("editor keeps focus when a chip goes away", async () => {
    function Harness() {
      const [value, setValue] = useState(fixture);
      return <EmailReviewEditor value={value} onChange={setValue} resolveFile={() => file} onPreview={vi.fn()} />;
    }
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Remove Lin, Grace 林雅婷" }));
    expect(screen.getByRole("button", { name: "Remove docs@seastar-forwarding.example" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("textbox", { name: "Add a Cc recipient" })).toHaveFocus();
  });

  it("editor adds a valid recipient and rejects an invalid one", async () => {
    const onChange = vi.fn();
    render(<EmailReviewEditor value={fixture} onChange={onChange} resolveFile={() => file} onPreview={vi.fn()} />);
    const addTo = screen.getByRole("textbox", { name: "Add a To recipient" });
    await userEvent.type(addTo, "x <x@y.co>{Enter}");
    expect(onChange).toHaveBeenCalledWith({ ...fixture, to: [...fixture.to, "x <x@y.co>"] });
    expect(addTo).toHaveValue("");

    onChange.mockClear();
    const addCc = screen.getByRole("textbox", { name: "Add a Cc recipient" });
    await userEvent.type(addCc, "nope{Enter}");
    expect(onChange).not.toHaveBeenCalled();
    expect(addCc).toHaveValue("nope");
    expect(addCc).toHaveAttribute("aria-invalid", "true");

    // Blur commits too, and a valid entry clears the invalid mark.
    await userEvent.clear(addCc);
    await userEvent.type(addCc, "ops@example.com");
    expect(addCc).not.toHaveAttribute("aria-invalid");
    await userEvent.tab();
    expect(onChange).toHaveBeenCalledWith({ ...fixture, cc: [...fixture.cc, "ops@example.com"] });
  });

  it("editor describes an invalid address and quotes a name with a comma", async () => {
    const onChange = vi.fn();
    render(<EmailReviewEditor value={fixture} onChange={onChange} resolveFile={() => file} onPreview={vi.fn()} />);
    const addTo = screen.getByRole("textbox", { name: "Add a To recipient" });
    await userEvent.type(addTo, "nope{Enter}");
    expect(addTo).toHaveAccessibleDescription("Enter a valid email address.");
    // --accent-red on white is 4.27:1; the error ink token clears 4.5:1.
    expect(screen.getByText("Enter a valid email address.")).toHaveClass("text-[var(--accent-dark-red)]");
    await userEvent.clear(addTo);
    expect(addTo).not.toHaveAccessibleDescription();
    await userEvent.type(addTo, "Lin, Grace <h@x.co>{Enter}");
    expect(onChange).toHaveBeenCalledWith({ ...fixture, to: [...fixture.to, '"Lin, Grace" <h@x.co>'] });
  });

  it("editor ignores the Enter that commits an IME composition", () => {
    const onChange = vi.fn();
    render(<EmailReviewEditor value={fixture} onChange={onChange} resolveFile={() => file} onPreview={vi.fn()} />);
    const addTo = screen.getByRole("textbox", { name: "Add a To recipient" });
    fireEvent.compositionStart(addTo);
    fireEvent.change(addTo, { target: { value: "王小明 <ming@x.co>" } });
    fireEvent.keyDown(addTo, { key: "Enter" });
    fireEvent.compositionEnd(addTo);
    fireEvent.keyDown(addTo, { key: "Enter", isComposing: true });
    expect(onChange).not.toHaveBeenCalled();
    expect(addTo).toHaveValue("王小明 <ming@x.co>");
    fireEvent.keyDown(addTo, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith({ ...fixture, to: [...fixture.to, "王小明 <ming@x.co>"] });
  });

  it("editor edits subject and keeps body line breaks", async () => {
    const onChange = vi.fn();
    render(<EmailReviewEditor value={fixture} onChange={onChange} resolveFile={() => file} onPreview={vi.fn()} />);
    const subject = screen.getByRole("textbox", { name: "Subject" });
    await userEvent.type(subject, "!");
    expect(onChange).toHaveBeenLastCalledWith({ ...fixture, subject: `${fixture.subject}!` });

    const body = screen.getByRole("textbox", { name: "Body" });
    expect(body).toHaveValue(fixture.body);
    await userEvent.type(body, "{Enter}");
    expect(onChange).toHaveBeenLastCalledWith({ ...fixture, body: `${fixture.body}\n` });
  });

  it("editor reports the text left in the add inputs and starts from defaultTyped", async () => {
    const onTypedChange = vi.fn();
    function Harness() {
      const [value, setValue] = useState(fixture);
      return (
        <EmailReviewEditor
          value={value}
          onChange={setValue}
          resolveFile={() => file}
          onPreview={vi.fn()}
          defaultTyped={{ to: "ops@exa", cc: "" }}
          onTypedChange={onTypedChange}
        />
      );
    }
    render(<Harness />);
    const addTo = screen.getByRole("textbox", { name: "Add a To recipient" });
    const addCc = screen.getByRole("textbox", { name: "Add a Cc recipient" });
    expect(addTo).toHaveValue("ops@exa");
    await userEvent.type(addTo, "mple.com");
    expect(onTypedChange).toHaveBeenLastCalledWith({ to: "ops@example.com", cc: "" });
    await userEvent.type(addTo, "{Enter}");
    expect(onTypedChange).toHaveBeenLastCalledWith({ to: "", cc: "" });
    expect(screen.getByText("ops@example.com")).toBeVisible();

    await userEvent.type(addTo, "nope");
    await userEvent.type(addCc, "Ops <ops@example.org>");
    expect(onTypedChange).toHaveBeenLastCalledWith({ to: "nope", cc: "Ops <ops@example.org>" });
    // Focusing To commits the Cc address on blur.
    await userEvent.clear(addTo);
    expect(onTypedChange).toHaveBeenLastCalledWith({ to: "", cc: "" });
    expect(screen.getByText("Ops")).toBeVisible();
  });

  it("editor flags an entry that is not an email address and removes it", async () => {
    const onChange = vi.fn();
    const value = { ...fixture, to: ["Lin, Grace", ...fixture.to] };
    render(<EmailReviewEditor value={value} onChange={onChange} resolveFile={() => file} onPreview={vi.fn()} />);
    expect(screen.getByText("Lin, Grace").parentElement).toHaveClass("text-[var(--accent-dark-red)]");
    await userEvent.click(screen.getByRole("button", { name: "Remove Lin, Grace" }));
    expect(onChange).toHaveBeenCalledWith(fixture);
  });

  it("editor names a blank entry so it can be removed", async () => {
    const onChange = vi.fn();
    render(
      <EmailReviewEditor value={{ ...fixture, to: [""] }} onChange={onChange} resolveFile={() => file} onPreview={vi.fn()} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Remove Blank" }));
    expect(onChange).toHaveBeenCalledWith({ ...fixture, to: [] });
  });

  it("editor chips keep the To name whole too", () => {
    render(<EmailReviewEditor value={fixture} onChange={vi.fn()} resolveFile={() => file} onPreview={vi.fn()} />);
    expect(screen.getByText("meiling_chen@northwind-trading.example")).toHaveClass("flex-1", "min-w-0", "truncate");
    expect(screen.getByText("NWT-陳美玲").className).not.toMatch(/flex|shrink|basis/);
  });

  it("editor previews the attachment", async () => {
    const onPreview = vi.fn();
    render(<EmailReviewEditor value={fixture} onChange={vi.fn()} resolveFile={() => file} onPreview={onPreview} />);
    await userEvent.click(screen.getByRole("button", { name: /裝船通知 公版/ }));
    expect(onPreview).toHaveBeenCalledWith(file);
  });
});
