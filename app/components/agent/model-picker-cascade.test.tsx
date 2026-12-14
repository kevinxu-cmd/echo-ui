// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ModelLogo, ModelPickerCascade } from "./model-picker-cascade";

const MODELS = [
  { id: "claude-sonnet", label: "Claude Sonnet", provider: "anthropic" },
  { id: "claude-opus", label: "Claude Opus", provider: "anthropic" },
  { id: "gpt-4o", label: "GPT-4o", provider: "openai" },
];

describe("ModelPickerCascade", () => {
  it("names the picked model on its provider row and picks another from the provider's submenu", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<ModelPickerCascade models={MODELS} selectedModelId="gpt-4o" onSelect={onSelect} />);
    await user.click(screen.getByRole("button", { name: "Select model" }));
    expect(await screen.findByRole("menuitem", { name: /openai\s*GPT-4o/ })).toBeInTheDocument();

    await user.keyboard("{ArrowDown}{ArrowRight}");
    await user.click(await screen.findByRole("menuitemradio", { name: "Claude Opus" }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("claude-opus", "anthropic");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

describe("ModelLogo", () => {
  const pathOf = (model: { id: string; label: string; provider: string }) =>
    render(<ModelLogo model={model} />).container.querySelector("path")?.getAttribute("d");

  it("draws the model family's mark, not the host's", () => {
    const direct = pathOf({ id: "claude-opus", label: "Claude Opus", provider: "anthropic" });
    const hosted = pathOf({ id: "openrouter/anthropic/claude-opus", label: "Claude Opus", provider: "OpenRouter" });
    const anthropic = pathOf({ id: "x", label: "x", provider: "anthropic" });
    expect(direct).toBeTruthy();
    expect(hosted).toBe(direct);
    expect(direct).not.toBe(anthropic);
  });

  it("draws brand colours only when asked, with Gemini's gradient", () => {
    const plain = render(<ModelLogo model={{ id: "gemini/gemini-3.1-flash-lite", provider: "gemini" }} />).container;
    expect(plain.querySelector("svg")).toHaveAttribute("fill", "currentColor");
    const gemini = render(<ModelLogo model={{ id: "gemini/gemini-3.1-flash-lite", provider: "gemini" }} brand />).container;
    expect(gemini.querySelector("svg")?.getAttribute("fill")).toMatch(/^url\(#/);
    expect(gemini.querySelector("linearGradient")).not.toBeNull();
    const claude = render(<ModelLogo model={{ id: "claude-opus-5-5", provider: "anthropic" }} brand />).container;
    expect(claude.querySelector("svg")).toHaveAttribute("fill", "#D97757");
    const gpt = render(<ModelLogo model={{ id: "gpt-5", provider: "openai" }} brand />).container;
    expect(gpt.querySelector("svg")).toHaveAttribute("fill", "currentColor");
  });

  it("falls back to the provider's initials for an unknown family", () => {
    const { container } = render(<ModelLogo model={{ id: "acme-1", provider: "Acme" }} />);
    expect(container.querySelector("svg")).toBeNull();
    expect(container).toHaveTextContent("Ac");
  });
});
