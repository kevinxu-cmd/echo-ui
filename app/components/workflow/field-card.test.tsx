// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { WorkflowFieldCard } from "./field-card";

function EditableCard({ initial = "Draft a reply" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <WorkflowFieldCard label="Input" value={value} onChange={setValue} minRows={8} maxRows={20} context="Support Triage" />
  );
}

describe("WorkflowFieldCard", () => {
  it("edits the value in place and in the larger editor", async () => {
    const user = userEvent.setup();
    render(<EditableCard initial="" />);
    await user.type(screen.getByLabelText("Input"), "Hello");
    expect(screen.getByLabelText("Input")).toHaveValue("Hello");

    await user.click(screen.getByRole("button", { name: "Expand Input" }));
    const dialog = await screen.findByRole("dialog", { name: "Input" });
    expect(dialog).toHaveTextContent("Support Triage");
    const big = screen.getByRole("textbox", { name: "Input" });
    expect(big).toHaveFocus();
    await user.type(big, " there");
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Input")).toHaveValue("Hello there");
  });

  it("folds the card away and back", async () => {
    const user = userEvent.setup();
    render(<EditableCard />);
    const fold = screen.getByRole("button", { name: "Input section" });
    expect(fold).toHaveAttribute("aria-expanded", "true");
    await user.click(fold);
    expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await user.click(fold);
    expect(screen.getByRole("textbox")).toHaveValue("Draft a reply");
  });

  it("copies the value and confirms it", async () => {
    const user = userEvent.setup();
    render(<EditableCard />);
    await user.click(screen.getByRole("button", { name: "Copy Input" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    await expect(window.navigator.clipboard.readText()).resolves.toBe("Draft a reply");
  });

  it("resizes from the keyboard and fits the text again on double-click", () => {
    render(<EditableCard />);
    const grip = screen.getByRole("button", { name: "Resize Input. Arrow keys change the height." });
    const body = screen.getByLabelText("Input");
    // jsdom lays nothing out, so the first step starts from the 60px floor.
    fireEvent.keyDown(grip, { key: "ArrowDown" });
    fireEvent.keyDown(grip, { key: "ArrowDown", shiftKey: true });
    expect(body).toHaveStyle({ height: "140px" });
    fireEvent.doubleClick(grip);
    expect(body.style.height).toBe("");
    expect(body).toHaveStyle({ minHeight: "181px", maxHeight: "416px" });
  });

  it("shows a read-only value without a text box", () => {
    render(<WorkflowFieldCard label="Output" value="" maxRows={20} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Output" })).toHaveTextContent("(empty)");
  });

  it("leaves the title to its section when header is off", () => {
    render(
      <>
        <label htmlFor="out-format">Output format</label>
        <WorkflowFieldCard header={false} id="out-format" label="Output format" value="Plain text" onChange={() => {}} maxRows={12} />
      </>,
    );
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Output format")).toHaveValue("Plain text");
    expect(screen.getByRole("button", { name: "Expand Output format" })).toBeInTheDocument();
  });
});
