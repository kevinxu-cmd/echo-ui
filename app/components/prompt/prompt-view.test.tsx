import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { PromptView } from "./prompt-view";

const PROMPT = [
  "You review contracts.",
  "",
  "## Every pass",
  "",
  "- **Quote** the clause.",
  "- Name the rule it breaks.",
].join("\n");

describe("PromptView", () => {
  it("switches from rendered markdown to the exact source and back", async () => {
    render(<PromptView prompt={PROMPT} />);
    expect(screen.getByRole("heading", { name: "Every pass" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "Prompt source" }));
    expect(screen.getByText(/## Every pass/).textContent).toBe(PROMPT);
    expect(screen.queryByRole("heading", { name: "Every pass" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "Prompt rendered" }));
    expect(screen.getByRole("heading", { name: "Every pass" })).toBeInTheDocument();
  });

  it.each([
    ["## Two", undefined, "Two", "H4"],
    ["## Two", 1, "Two", "H3"],
    ["#### Four", undefined, "Four", "H6"],
    ["###### Six", undefined, "Six", "H6"],
  ] as const)("nests %s under a host at level %s", (prompt, hostHeadingLevel, name, tag) => {
    render(<PromptView prompt={prompt} hostHeadingLevel={hostHeadingLevel} />);
    expect(screen.getByRole("heading", { name }).tagName).toBe(tag);
  });
});
