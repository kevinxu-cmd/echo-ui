import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { GenerateButton } from "./generate-button";

function renderButton(props: Partial<Parameters<typeof GenerateButton>[0]> = {}) {
  const onGenerate = vi.fn();
  render(
    <GenerateButton
      label="Generate description"
      loadingLabel="Generating…"
      onGenerate={onGenerate}
      {...props}
    />,
  );
  return { onGenerate, button: screen.getByRole("button") };
}

describe("GenerateButton", () => {
  it("generates on click and names itself after what it writes", async () => {
    const user = userEvent.setup();
    const { onGenerate, button } = renderButton();
    expect(button).toHaveAccessibleName("Generate description");
    await user.click(button);
    expect(onGenerate).toHaveBeenCalledOnce();
  });

  it("explains why it is off instead of hiding the reason behind a disabled button", async () => {
    const user = userEvent.setup();
    const { onGenerate, button } = renderButton({ disabledReason: "Add a prompt first." });
    expect(button).toHaveAttribute("aria-disabled", "true");
    // Hover before clicking: Radix closes a tooltip on pointerdown and keeps it
    // shut until the pointer leaves, which is the browser behaviour too.
    await user.hover(button);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Add a prompt first.");
    await user.click(button);
    expect(onGenerate).not.toHaveBeenCalled();
  });

  it("ignores clicks while a generation is in flight", async () => {
    const user = userEvent.setup();
    const { onGenerate, button } = renderButton({ loading: true });
    expect(button).toHaveAccessibleName("Generating…");
    expect(button).toHaveAttribute("aria-busy", "true");
    await user.click(button);
    expect(onGenerate).not.toHaveBeenCalled();
  });
});
